-- =============================================================================
-- 96 · Crear enlaces de formulario desde cualquier rol autenticado
--
-- Fecha: 2026-12-18
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- El botón «Compartir formulario» debe estar disponible para cualquier usuario
-- autenticado que consulte compromisos (incluida Alta Dirección o consulta),
-- porque crear el enlace no modifica el compromiso: solo genera una capacidad
-- bearer para recibir modificaciones sugeridas. La política restrictiva
-- `r_rol_insert` exigía `core.puede_crear()`, que esos roles no tienen.
--
-- QUÉ CAMBIA
--   · Se retira `r_rol_insert` de `core.compromiso_formularios`.
--   · Se conserva `p_insert` (clasificación >= 2 y nivel <= máximo del rol),
--     de modo que `externo_publico` (nivel 1) sigue sin poder crear enlaces.
-- =============================================================================

begin;

drop policy if exists r_rol_insert on core.compromiso_formularios;

insert into core.migracion_log (clave)
values ('96_formulario_crear_cualquier_rol_2026_12_18')
on conflict (clave) do nothing;

commit;

-- Reversión manual (comentada)
-- begin;
-- create policy r_rol_insert on core.compromiso_formularios as restrictive
--   for insert to public with check (core.puede_crear());
-- delete from core.migracion_log where clave = '96_formulario_crear_cualquier_rol_2026_12_18';
-- commit;
