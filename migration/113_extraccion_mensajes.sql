-- =============================================================================
-- 113 · Extracción e importación de mensajes de WhatsApp (WAHA) y correo (Gmail)
--
-- POR QUÉ EXISTE
-- --------------
-- La vista de extracción permite consultar mensajes de grupos de WhatsApp vía
-- WAHA y correos vía Gmail API, seleccionarlos y persistirlos en AVISA. Esta
-- migración crea las tres tablas de la funcionalidad:
--
--   avisa.extraccion_config   · fila única con accesos y secretos cifrados
--   avisa.extraccion_keyword  · listas de términos por ámbito (whatsapp/correo)
--   avisa.extraccion_mensaje  · mensajes importados con deduplicación por origen
--
-- No se toca `avisa.raw_ingest`: esa tabla pertenece al pipeline automático y
-- exige `sender_hmac` y partición mensual. La extracción es una selección
-- humana con trazabilidad de lote.
--
-- IDEMPOTENTE / ADITIVA
--   `create schema if not exists`, `create table if not exists`,
--   `create index if not exists`, `drop policy if exists` + `create policy` e
--   `insert ... on conflict do nothing`. No borra ni altera objetos existentes.
-- =============================================================================

begin;

create schema if not exists avisa;

create table if not exists core.migracion_log (
    clave       text        primary key,
    aplicada_en timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 1 · avisa.extraccion_config — fila única (id = 1)
--     Los secretos se guardan cifrados con pgp_sym_encrypt y una pista de los
--     últimos 4 caracteres para enmascarar en GET sin descifrar.
-- -----------------------------------------------------------------------------
create table if not exists avisa.extraccion_config (
    id                            smallint    primary key default 1
        check (id = 1),
    waha_base_url                 text
        check (waha_base_url is null
               or (char_length(waha_base_url) <= 512
                   and waha_base_url ~ '^https?://[^@?#[:space:]]+$')),
    waha_session                  text
        check (waha_session is null
               or waha_session ~ '^[A-Za-z0-9_-]{1,64}$'),
    waha_api_key_cifrada          bytea,
    waha_api_key_pista            text
        check (waha_api_key_pista is null
               or char_length(waha_api_key_pista) <= 4),
    google_client_id              text
        check (google_client_id is null
               or char_length(google_client_id) <= 256),
    google_client_secret_cifrado  bytea,
    google_client_secret_pista    text
        check (google_client_secret_pista is null
               or char_length(google_client_secret_pista) <= 4),
    google_refresh_token_cifrado  bytea,
    google_refresh_token_pista    text
        check (google_refresh_token_pista is null
               or char_length(google_refresh_token_pista) <= 4),
    google_user_id                text        not null default 'me'
        check (char_length(google_user_id) <= 320
               and (google_user_id = 'me'
                    or google_user_id ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
    actualizado_por               uuid,
    actualizado_en                timestamptz not null default now()
);

comment on table avisa.extraccion_config is
    'Configuración de accesos para la extracción de mensajes (WAHA y Gmail API). '
    'Fila única (id = 1). Los secretos se guardan cifrados con pgp_sym_encrypt '
    'usando APP_CRYPTO_KEY; la pista de 4 caracteres sólo sirve para enmascarar. '
    'La BD tiene prioridad sobre las variables de entorno.';
comment on column avisa.extraccion_config.id is
    'Fila única: siempre 1.';
comment on column avisa.extraccion_config.waha_base_url is
    'URL base de WAHA (http/https, sin credenciales, query ni hash).';
comment on column avisa.extraccion_config.waha_session is
    'Nombre de la sesión de WAHA: [A-Za-z0-9_-]{1,64}.';
comment on column avisa.extraccion_config.waha_api_key_cifrada is
    'API key de WAHA cifrada con pgp_sym_encrypt (AES-256).';
comment on column avisa.extraccion_config.waha_api_key_pista is
    'Últimos 4 caracteres de la API key de WAHA. No es secreto; sólo máscara.';
comment on column avisa.extraccion_config.google_client_id is
    'Client ID de OAuth 2.0 de Google. No es secreto.';
comment on column avisa.extraccion_config.google_client_secret_cifrado is
    'Client secret de OAuth 2.0 de Google cifrado.';
comment on column avisa.extraccion_config.google_client_secret_pista is
    'Últimos 4 caracteres del client secret. No es secreto; sólo máscara.';
comment on column avisa.extraccion_config.google_refresh_token_cifrado is
    'Refresh token de Google cifrado.';
comment on column avisa.extraccion_config.google_refresh_token_pista is
    'Últimos 4 caracteres del refresh token. No es secreto; sólo máscara.';
comment on column avisa.extraccion_config.google_user_id is
    'Usuario de Gmail API: "me" o un correo electrónico.';
comment on column avisa.extraccion_config.actualizado_por is
    'Usuario que guardó la configuración (core.usuarios.id de la sesión).';
comment on column avisa.extraccion_config.actualizado_en is
    'Momento del último guardado de la configuración.';

-- -----------------------------------------------------------------------------
-- 2 · avisa.extraccion_keyword — términos guardados por ámbito
-- -----------------------------------------------------------------------------
create table if not exists avisa.extraccion_keyword (
    id                  uuid        primary key default gen_random_uuid(),
    ambito              text        not null
        check (ambito in ('whatsapp', 'correo')),
    termino             text        not null
        check (char_length(btrim(termino)) between 1 and 80),
    termino_normalizado text        not null
        check (char_length(termino_normalizado) between 1 and 80),
    creado_por          uuid,
    creado_en           timestamptz not null default now(),
    constraint extraccion_keyword_ambito_termino_key
        unique (ambito, termino_normalizado)
);

comment on table avisa.extraccion_keyword is
    'Listas de keywords por ámbito (whatsapp/correo) para filtrar mensajes. '
    'La unicidad es por término normalizado (sin tildes, minúsculas, espacios '
    'colapsados), de modo que «Sequía» y «sequia» son el mismo término.';
comment on column avisa.extraccion_keyword.id is
    'Identificador interno de la keyword.';
comment on column avisa.extraccion_keyword.ambito is
    'Ámbito de la keyword: whatsapp o correo.';
comment on column avisa.extraccion_keyword.termino is
    'Texto visible del término, 1–80 caracteres tras trim.';
comment on column avisa.extraccion_keyword.termino_normalizado is
    'Término normalizado para comparar y deduplicar.';
comment on column avisa.extraccion_keyword.creado_por is
    'Usuario que creó la keyword (core.usuarios.id de la sesión).';
comment on column avisa.extraccion_keyword.creado_en is
    'Momento de creación de la keyword.';

create index if not exists ix_extraccion_keyword_ambito_termino
    on avisa.extraccion_keyword (ambito, termino_normalizado);

-- -----------------------------------------------------------------------------
-- 3 · avisa.extraccion_mensaje — mensajes importados
-- -----------------------------------------------------------------------------
create table if not exists avisa.extraccion_mensaje (
    id              uuid        primary key default gen_random_uuid(),
    ambito          text        not null
        check (ambito in ('whatsapp', 'correo')),
    origen_id       text        not null
        check (char_length(origen_id) between 1 and 256),
    lote_id         uuid        not null,
    grupo_id        text,
    grupo_nombre    text,
    fecha_mensaje   timestamptz not null,
    autor           text,
    asunto          text,
    texto           text        not null default ''
        check (char_length(texto) <= 20000),
    tiene_adjuntos  boolean     not null default false,
    adjuntos_json   jsonb       not null default '[]'::jsonb
        check (jsonb_typeof(adjuntos_json) = 'array'),
    payload_json    jsonb       not null default '{}'::jsonb
        check (jsonb_typeof(payload_json) = 'object'),
    importado_por   uuid,
    importado_en    timestamptz not null default now(),
    constraint extraccion_mensaje_ambito_origen_key
        unique (ambito, origen_id)
);

comment on table avisa.extraccion_mensaje is
    'Mensajes de WhatsApp o correo seleccionados e importados desde la vista de '
    'extracción. La deduplicación es por (ambito, origen_id): reimportar el '
    'mismo mensaje no crea una fila nueva. Sólo se guardan metadatos de '
    'adjuntos, nunca su contenido.';
comment on column avisa.extraccion_mensaje.id is
    'Identificador interno del mensaje importado.';
comment on column avisa.extraccion_mensaje.ambito is
    'Ámbito del mensaje: whatsapp o correo.';
comment on column avisa.extraccion_mensaje.origen_id is
    'Id del mensaje en WAHA o Gmail.';
comment on column avisa.extraccion_mensaje.lote_id is
    'Agrupa los mensajes de una misma importación.';
comment on column avisa.extraccion_mensaje.grupo_id is
    'JID del grupo de WhatsApp o id de la etiqueta de Gmail.';
comment on column avisa.extraccion_mensaje.grupo_nombre is
    'Nombre visible del grupo o etiqueta.';
comment on column avisa.extraccion_mensaje.fecha_mensaje is
    'Fecha normalizada del mensaje (UTC).';
comment on column avisa.extraccion_mensaje.autor is
    'Participante o remitente del mensaje.';
comment on column avisa.extraccion_mensaje.asunto is
    'Asunto del correo. Sólo aplica a ámbito correo.';
comment on column avisa.extraccion_mensaje.texto is
    'Texto del mensaje, truncado a 20 000 caracteres.';
comment on column avisa.extraccion_mensaje.tiene_adjuntos is
    'Indica si el mensaje tiene adjuntos o media.';
comment on column avisa.extraccion_mensaje.adjuntos_json is
    'Metadatos de adjuntos (nombre, mime, tamaño). Nunca el contenido.';
comment on column avisa.extraccion_mensaje.payload_json is
    'Payload normalizado y campos extra del proveedor.';
comment on column avisa.extraccion_mensaje.importado_por is
    'Usuario que realizó la importación (core.usuarios.id de la sesión).';
comment on column avisa.extraccion_mensaje.importado_en is
    'Momento de la importación.';

create index if not exists ix_extraccion_mensaje_ambito_fecha
    on avisa.extraccion_mensaje (ambito, fecha_mensaje desc);
create index if not exists ix_extraccion_mensaje_ambito_grupo_fecha
    on avisa.extraccion_mensaje (ambito, grupo_id, fecha_mensaje desc);
create index if not exists ix_extraccion_mensaje_lote
    on avisa.extraccion_mensaje (lote_id);

-- -----------------------------------------------------------------------------
-- 4 · RLS y políticas
-- -----------------------------------------------------------------------------
alter table avisa.extraccion_config enable row level security;
alter table avisa.extraccion_config force row level security;
alter table avisa.extraccion_keyword enable row level security;
alter table avisa.extraccion_keyword force row level security;
alter table avisa.extraccion_mensaje enable row level security;
alter table avisa.extraccion_mensaje force row level security;

do $$
begin
    -- extraccion_config: lectura para quien puede editar; escritura sólo admin.
    execute 'drop policy if exists p_extraccion_config_select on avisa.extraccion_config';
    execute $f$
        create policy p_extraccion_config_select on avisa.extraccion_config
            as permissive for select to public
            using (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_extraccion_config_insert on avisa.extraccion_config';
    execute $f$
        create policy p_extraccion_config_insert on avisa.extraccion_config
            as permissive for insert to public
            with check (current_setting('app.rol_codigo', true) = 'administrador')
    $f$;
    execute 'drop policy if exists p_extraccion_config_update on avisa.extraccion_config';
    execute $f$
        create policy p_extraccion_config_update on avisa.extraccion_config
            as permissive for update to public
            using (current_setting('app.rol_codigo', true) = 'administrador')
            with check (current_setting('app.rol_codigo', true) = 'administrador')
    $f$;

    -- extraccion_keyword: lectura desde clasificación 1; escritura con puede_editar.
    execute 'drop policy if exists p_extraccion_keyword_select on avisa.extraccion_keyword';
    execute $f$
        create policy p_extraccion_keyword_select on avisa.extraccion_keyword
            as permissive for select to public
            using (core.clasificacion_max() >= 1)
    $f$;
    execute 'drop policy if exists p_extraccion_keyword_insert on avisa.extraccion_keyword';
    execute $f$
        create policy p_extraccion_keyword_insert on avisa.extraccion_keyword
            as permissive for insert to public
            with check (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_extraccion_keyword_update on avisa.extraccion_keyword';
    execute $f$
        create policy p_extraccion_keyword_update on avisa.extraccion_keyword
            as permissive for update to public
            using (core.puede_editar())
            with check (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_extraccion_keyword_delete on avisa.extraccion_keyword';
    execute $f$
        create policy p_extraccion_keyword_delete on avisa.extraccion_keyword
            as permissive for delete to public
            using (core.puede_editar())
    $f$;

    -- extraccion_mensaje: lectura desde clasificación 2; escritura con puede_editar;
    -- borrado con puede_eliminar.
    execute 'drop policy if exists p_extraccion_mensaje_select on avisa.extraccion_mensaje';
    execute $f$
        create policy p_extraccion_mensaje_select on avisa.extraccion_mensaje
            as permissive for select to public
            using (core.clasificacion_max() >= 2)
    $f$;
    execute 'drop policy if exists p_extraccion_mensaje_insert on avisa.extraccion_mensaje';
    execute $f$
        create policy p_extraccion_mensaje_insert on avisa.extraccion_mensaje
            as permissive for insert to public
            with check (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_extraccion_mensaje_update on avisa.extraccion_mensaje';
    execute $f$
        create policy p_extraccion_mensaje_update on avisa.extraccion_mensaje
            as permissive for update to public
            using (core.puede_editar())
            with check (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_extraccion_mensaje_delete on avisa.extraccion_mensaje';
    execute $f$
        create policy p_extraccion_mensaje_delete on avisa.extraccion_mensaje
            as permissive for delete to public
            using (core.puede_eliminar())
    $f$;
end
$$;

-- -----------------------------------------------------------------------------
-- 5 · Privilegios para el rol de la aplicación (avisa_api hereda de avisa_app)
-- -----------------------------------------------------------------------------
do $$
begin
    if exists (select 1 from pg_roles where rolname = 'avisa_app') then
        execute 'grant usage on schema avisa to avisa_app';
        execute 'grant select, insert, update, delete on avisa.extraccion_config to avisa_app';
        execute 'grant select, insert, update, delete on avisa.extraccion_keyword to avisa_app';
        execute 'grant select, insert, update, delete on avisa.extraccion_mensaje to avisa_app';
    else
        raise notice 'rol avisa_app ausente: no se otorgaron privilegios sobre la capa 113';
    end if;
end
$$;

insert into core.migracion_log (clave)
values ('113_extraccion_mensajes')
on conflict (clave) do nothing;

-- -----------------------------------------------------------------------------
-- 6 · Guardas finales
-- -----------------------------------------------------------------------------
do $$
begin
    if to_regclass('avisa.extraccion_config') is null then
        raise exception 'no se creó avisa.extraccion_config';
    end if;
    if to_regclass('avisa.extraccion_keyword') is null then
        raise exception 'no se creó avisa.extraccion_keyword';
    end if;
    if to_regclass('avisa.extraccion_mensaje') is null then
        raise exception 'no se creó avisa.extraccion_mensaje';
    end if;
end
$$;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
--
-- begin;
-- drop table if exists avisa.extraccion_mensaje;
-- drop table if exists avisa.extraccion_keyword;
-- drop table if exists avisa.extraccion_config;
-- delete from core.migracion_log where clave = '113_extraccion_mensajes';
-- commit;
