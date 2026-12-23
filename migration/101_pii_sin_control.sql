-- =============================================================================
-- 101 · PII sin control (temporal)
--
-- Desactiva la protección de PII mientras se configura correctamente:
--   · El descifrado ya no exige nivel de clasificación 3 ni motivo.
--   · No se registra auditoría de acceso a datos personales.
--   · Se devuelven los datos de cualquier actor con ficha, sin filtrar por
--     nivel de clasificación.
--
-- Se mantiene la exigencia de `app.crypto_key` (sin clave no hay descifrado).
-- Para restaurar la protección, volver a la definición anterior de la función.
-- =============================================================================

begin;

create or replace function core.actor_datos_personales_descifrar(
    p_actor_uid uuid,
    p_motivo text
)
returns table(dni text, email text, telefono text)
language plpgsql
security definer
set search_path to 'pg_catalog', 'core', 'audit'
as $function$
declare
    v_clave text := current_setting('app.crypto_key', true);
    v_fila  core.actor_datos_personales%rowtype;
begin
    if v_clave is null or v_clave = '' then
        raise exception 'No hay clave en la sesión: falta app.crypto_key'
            using errcode = '42501';
    end if;

    select * into v_fila
      from core.actor_datos_personales d
     where d.actor_uid = p_actor_uid;

    if not found then
        raise exception 'El actor % no existe', p_actor_uid using errcode = 'P0002';
    end if;

    return query
    select case when v_fila.dni_cifrado is not null
                then public.pgp_sym_decrypt(v_fila.dni_cifrado, v_clave) end,
           case when v_fila.email_cifrado is not null
                then public.pgp_sym_decrypt(v_fila.email_cifrado, v_clave) end,
           case when v_fila.telefono_cifrado is not null
                then public.pgp_sym_decrypt(v_fila.telefono_cifrado, v_clave) end;
end $function$;

insert into core.migracion_log (clave)
values ('101_pii_sin_control')
on conflict (clave) do nothing;

commit;
