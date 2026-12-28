-- =============================================================================
--  Test 114 · Compromisos, acciones sensibles y multisectoriales
--
--  Cómo se ejecuta (después de aplicar migration/114_compromisos_tres_clases.sql):
--    psql -v ON_ERROR_STOP=1 -f migration/tests/test_114_compromisos_tres_clases.sql
--
--  Todo ocurre en una transacción que termina en ROLLBACK. Las filas de prueba
--  se crean con el rol de la conexión y luego se verifican triggers, RLS y
--  privilegios. Criterio de éxito: ninguna excepción y ninguna línea "FALLO".
-- =============================================================================

\set ON_ERROR_STOP on
\echo ''
\echo '=== TEST 114 · Compromisos, acciones sensibles y multisectoriales ==='

BEGIN;

SELECT set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

-- -----------------------------------------------------------------------------
-- 0 · Catálogo de 5 estados y mapeos
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  n int;
  v_id smallint;
BEGIN
  SELECT count(*) INTO n FROM core.cat_estados_seguimiento;
  IF n <> 5 THEN
    RAISE EXCEPTION 'FALLO 0a: cat_estados_seguimiento tiene % filas; esperadas 5', n;
  END IF;
  RAISE NOTICE 'OK 0a · cat_estados_seguimiento tiene 5 estados';

  SELECT id INTO v_id FROM core.cat_estados_seguimiento WHERE codigo = 'cumplido';
  IF v_id IS NULL OR NOT (SELECT es_terminal FROM core.cat_estados_seguimiento WHERE id = v_id) THEN
    RAISE EXCEPTION 'FALLO 0b: cumplido debe existir y ser terminal';
  END IF;
  SELECT id INTO v_id FROM core.cat_estados_seguimiento WHERE codigo = 'desestimado';
  IF v_id IS NULL OR NOT (SELECT es_terminal FROM core.cat_estados_seguimiento WHERE id = v_id) THEN
    RAISE EXCEPTION 'FALLO 0c: desestimado debe existir y ser terminal';
  END IF;
  SELECT id INTO v_id FROM core.cat_estados_seguimiento WHERE codigo = 'incumplido';
  IF v_id IS NULL OR (SELECT es_terminal FROM core.cat_estados_seguimiento WHERE id = v_id) THEN
    RAISE EXCEPTION 'FALLO 0d: incumplido no debe ser terminal';
  END IF;
  RAISE NOTICE 'OK 0b · terminales y no terminales correctos';
END $$;

DO $$
DECLARE
  v_legado_id smallint;
  v_nuevo_id smallint;
BEGIN
  -- Mapeo legado -> nuevo (por código, tolerante a normalizar_ref).
  SELECT id INTO v_legado_id FROM core.cat_estados_compromiso
   WHERE core.normalizar_ref(codigo) = core.normalizar_ref('Vigente_Pendiente');
  IF v_legado_id IS NOT NULL THEN
    SELECT core.estado_seguimiento_desde_legado(v_legado_id) INTO v_nuevo_id;
    IF v_nuevo_id IS DISTINCT FROM 1 THEN
      RAISE EXCEPTION 'FALLO 0e: Vigente_Pendiente debe mapear a sin_informacion (1), dio %', v_nuevo_id;
    END IF;
  END IF;

  SELECT id INTO v_legado_id FROM core.cat_estados_compromiso
   WHERE core.normalizar_ref(codigo) = core.normalizar_ref('Vigente_Vencido');
  IF v_legado_id IS NOT NULL THEN
    SELECT core.estado_seguimiento_desde_legado(v_legado_id) INTO v_nuevo_id;
    IF v_nuevo_id IS DISTINCT FROM 3 THEN
      RAISE EXCEPTION 'FALLO 0f: Vigente_Vencido debe mapear a incumplido (3), dio %', v_nuevo_id;
    END IF;
  END IF;

  SELECT id INTO v_legado_id FROM core.cat_estados_compromiso
   WHERE core.normalizar_ref(codigo) = core.normalizar_ref('Cumplido');
  IF v_legado_id IS NOT NULL THEN
    SELECT core.estado_seguimiento_desde_legado(v_legado_id) INTO v_nuevo_id;
    IF v_nuevo_id IS DISTINCT FROM 4 THEN
      RAISE EXCEPTION 'FALLO 0g: Cumplido debe mapear a cumplido (4), dio %', v_nuevo_id;
    END IF;
  END IF;

  SELECT id INTO v_legado_id FROM core.cat_estados_compromiso
   WHERE core.normalizar_ref(codigo) = core.normalizar_ref('Desestimado');
  IF v_legado_id IS NOT NULL THEN
    SELECT core.estado_seguimiento_desde_legado(v_legado_id) INTO v_nuevo_id;
    IF v_nuevo_id IS DISTINCT FROM 5 THEN
      RAISE EXCEPTION 'FALLO 0h: Desestimado debe mapear a desestimado (5), dio %', v_nuevo_id;
    END IF;
  END IF;

  -- Mapeo nuevo -> legado.
  IF core.estado_legado_desde_seguimiento(1::smallint) IS NULL
     OR core.estado_legado_desde_seguimiento(2::smallint) IS NULL
     OR core.estado_legado_desde_seguimiento(3::smallint) IS NULL
     OR core.estado_legado_desde_seguimiento(4::smallint) IS NULL
     OR core.estado_legado_desde_seguimiento(5::smallint) IS NULL THEN
    RAISE EXCEPTION 'FALLO 0i: el mapeo nuevo -> legado devolvió NULL';
  END IF;
  RAISE NOTICE 'OK 0c · mapeos legado <-> seguimiento';
END $$;

-- -----------------------------------------------------------------------------
-- 1 · Estructura de core.compromisos
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  n int;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'core' AND table_name = 'compromisos'
       AND column_name = 'clase' AND is_nullable = 'NO'
  ) THEN
    RAISE EXCEPTION 'FALLO 1a: falta core.compromisos.clase NOT NULL';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'core' AND table_name = 'compromisos'
       AND column_name = 'caso_id' AND is_nullable = 'NO'
  ) THEN
    RAISE EXCEPTION 'FALLO 1b: caso_id debe ser nullable';
  END IF;

  SELECT count(*) INTO n
    FROM pg_constraint
   WHERE conrelid = 'core.compromisos'::regclass
     AND conname IN (
       'chk_compromisos_clase',
       'chk_compromisos_caso_por_clase',
       'chk_compromisos_mesa_multisectorial',
       'chk_compromisos_cadencia_meses',
       'chk_compromisos_cadencia_dias',
       'chk_compromisos_cadencia_por_clase',
       'chk_compromisos_madurez_probatoria',
       'chk_compromisos_clima_social',
       'chk_compromisos_fuente_tipo',
       'chk_compromisos_version_positiva'
     );
  IF n <> 10 THEN
    RAISE EXCEPTION 'FALLO 1c: se esperaban 10 restricciones nuevas en core.compromisos, hay %', n;
  END IF;
  RAISE NOTICE 'OK 1 · columnas y restricciones de core.compromisos';
END $$;

-- -----------------------------------------------------------------------------
-- 2 · Backfill de filas existentes (si las hay)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n
    FROM core.compromisos
   WHERE es_legado = true
     AND (clase <> 'compromiso'
          OR estado_seguimiento_id IS NULL
          OR cadencia_meses IS NULL
          OR version IS NULL
          OR version < 1
          OR titulo IS NULL
          OR descripcion_inicial IS NULL
          OR descripcion_actual IS NULL
          OR fecha_ultima_actualizacion IS NULL);
  IF n > 0 THEN
    RAISE EXCEPTION 'FALLO 2a: % filas legadas quedaron incompletas', n;
  END IF;
  RAISE NOTICE 'OK 2 · filas legadas completas (si existían)';
END $$;

DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n
    FROM core.hitos_compromiso h
   WHERE NOT EXISTS (
     SELECT 1
       FROM core.hitos_compromiso_estado_historico hist
      WHERE hist.hito_id = h.id
   );
  IF n > 0 THEN
    RAISE EXCEPTION 'FALLO 2b: % hitos quedaron sin historial inicial', n;
  END IF;
  RAISE NOTICE 'OK 2b · todos los hitos tienen historial inicial';
END $$;

-- -----------------------------------------------------------------------------
-- 3 · Trigger de seguimiento: sincronización e idempotencia
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_unidad integer;
  v_id uuid;
  v_estado_legado smallint;
  v_version integer;
  v_fecha timestamptz;
  v_fecha2 timestamptz;
BEGIN
  SELECT id INTO v_unidad FROM core.cat_unidades_organicas ORDER BY id LIMIT 1;
  IF v_unidad IS NULL THEN
    RAISE NOTICE 'SKIP 3 · no hay cat_unidades_organicas para probar el trigger';
    RETURN;
  END IF;

  INSERT INTO core.compromisos
    (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
     accion_compromiso, tipo_compromiso, estado_seguimiento_id,
     cadencia_dias, madurez_probatoria, titulo, descripcion_inicial,
     descripcion_actual, es_legado, version)
  VALUES
    ('TEST-114_COMP001', 'accion_sensible', NULL, v_unidad, current_date,
     'Acción sensible de prueba', 'Actividad', 2,
     21, 'verbal', 'Acción sensible de prueba', 'Acción sensible de prueba',
     'Acción sensible de prueba', false, 1)
  RETURNING id, estado_id, version, fecha_ultima_actualizacion
       INTO v_id, v_estado_legado, v_version, v_fecha;

  IF v_estado_legado IS DISTINCT FROM core.estado_legado_desde_seguimiento(2::smallint) THEN
    RAISE EXCEPTION 'FALLO 3a: INSERT no sincronizó estado_id legado (dio %)', v_estado_legado;
  END IF;
  IF v_version IS DISTINCT FROM 1 OR v_fecha IS NULL THEN
    RAISE EXCEPTION 'FALLO 3b: INSERT no fijó version=1 y fecha_ultima_actualizacion';
  END IF;
  RAISE NOTICE 'OK 3a · INSERT sincroniza estado legado y fija versión/fecha';

  -- Se envejece la fecha con el trigger desactivado para comprobar que un
  -- cambio efectivo la mueve a now() (dentro de una transacción now() es fijo).
  execute 'alter table core.compromisos disable trigger tg_compromisos_seguimiento';
  update core.compromisos
     set fecha_ultima_actualizacion = now() - interval '2 days'
   where id = v_id;
  execute 'alter table core.compromisos enable trigger tg_compromisos_seguimiento';
  select fecha_ultima_actualizacion into v_fecha
    from core.compromisos where id = v_id;

  -- Cambio de estado sustantivo con fuente: sube versión y mueve fecha.
  UPDATE core.compromisos
     SET estado_seguimiento_id = 4,
         fuente_actualizacion = 'Oficio de prueba 114'
   WHERE id = v_id
  RETURNING estado_id, version, fecha_ultima_actualizacion
       INTO v_estado_legado, v_version, v_fecha2;

  IF v_estado_legado IS DISTINCT FROM core.estado_legado_desde_seguimiento(4::smallint) THEN
    RAISE EXCEPTION 'FALLO 3c: UPDATE no sincronizó estado_id legado a Cumplido';
  END IF;
  IF v_version IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'FALLO 3d: UPDATE efectivo no incrementó version (dio %)', v_version;
  END IF;
  IF v_fecha2 IS NOT DISTINCT FROM v_fecha THEN
    RAISE EXCEPTION 'FALLO 3e: UPDATE efectivo no movió fecha_ultima_actualizacion';
  END IF;
  RAISE NOTICE 'OK 3b · UPDATE efectivo incrementa versión y mueve fecha';

  -- Cambio no efectivo (priorizado): conserva versión y fecha.
  UPDATE core.compromisos
     SET priorizado = true
   WHERE id = v_id
  RETURNING version, fecha_ultima_actualizacion
       INTO v_version, v_fecha;

  IF v_version IS DISTINCT FROM 2 OR v_fecha IS DISTINCT FROM v_fecha2 THEN
    RAISE EXCEPTION 'FALLO 3f: UPDATE no efectivo movió versión o fecha';
  END IF;
  RAISE NOTICE 'OK 3c · UPDATE no efectivo conserva versión y fecha';

  -- Cambio efectivo de clima: sube versión y mueve fecha.
  execute 'alter table core.compromisos disable trigger tg_compromisos_seguimiento';
  update core.compromisos
     set fecha_ultima_actualizacion = now() - interval '2 days'
   where id = v_id;
  execute 'alter table core.compromisos enable trigger tg_compromisos_seguimiento';
  select fecha_ultima_actualizacion into v_fecha
    from core.compromisos where id = v_id;
  UPDATE core.compromisos
     SET clima_social = 'alineado'
   WHERE id = v_id
  RETURNING version, fecha_ultima_actualizacion
       INTO v_version, v_fecha2;

  IF v_version IS DISTINCT FROM 3 OR v_fecha2 IS NOT DISTINCT FROM v_fecha THEN
    RAISE EXCEPTION 'FALLO 3g: UPDATE de clima no incrementó versión/fecha';
  END IF;

  -- Mismo valor efectivo: conserva versión y fecha.
  UPDATE core.compromisos
     SET clima_social = 'alineado'
   WHERE id = v_id
  RETURNING version, fecha_ultima_actualizacion
       INTO v_version, v_fecha;

  IF v_version IS DISTINCT FROM 3 OR v_fecha IS DISTINCT FROM v_fecha2 THEN
    RAISE EXCEPTION 'FALLO 3h: UPDATE con mismo valor movió versión o fecha';
  END IF;
  RAISE NOTICE 'OK 3d · idempotencia del trigger de seguimiento';
END $$;

-- -----------------------------------------------------------------------------
-- 4 · Tablas nuevas, restricciones e índices
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  n int;
BEGIN
  IF to_regclass('core.compromiso_actualizaciones') IS NULL
     OR to_regclass('core.compromiso_propuestas') IS NULL
     OR to_regclass('core.compromiso_conflictos') IS NULL
     OR to_regclass('core.compromiso_vinculos') IS NULL
     OR to_regclass('core.compromiso_ia_propuestas') IS NULL THEN
    RAISE EXCEPTION 'FALLO 4a: falta alguna tabla nueva';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'chk_compromiso_vinculos_no_auto'
       AND conrelid = 'core.compromiso_vinculos'::regclass
  ) THEN
    RAISE EXCEPTION 'FALLO 4b: falta CHECK origen_id <> destino_id en vínculos';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
     WHERE schemaname = 'core'
       AND indexname = 'ux_compromiso_vinculos_activo'
  ) THEN
    RAISE EXCEPTION 'FALLO 4c: falta índice único parcial de vínculos activos';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
     WHERE schemaname = 'core'
       AND indexname = 'ux_compromiso_actualizaciones_idempotency'
  ) THEN
    RAISE EXCEPTION 'FALLO 4d: falta índice único de idempotencia de cortes';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'hitos_compromiso_estado_historico_hito_id_fecha_corte_key'
       AND conrelid = 'core.hitos_compromiso_estado_historico'::regclass
  ) THEN
    RAISE EXCEPTION 'FALLO 4e: sigue existiendo el UNIQUE (hito_id, fecha_corte)';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
     WHERE schemaname = 'core'
       AND indexname = 'ix_hitos_compromiso_estado_historico_registrado'
  ) THEN
    RAISE EXCEPTION 'FALLO 4f: falta índice (hito_id, registrado_en DESC)';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'core' AND table_name = 'hitos_compromiso'
       AND column_name = 'madurez_probatoria'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'core' AND table_name = 'hitos_compromiso'
       AND column_name = 'unidad_responsable_id'
  ) THEN
    RAISE EXCEPTION 'FALLO 4g: faltan columnas nuevas en hitos_compromiso';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'core' AND table_name = 'compromiso_formularios'
       AND column_name = 'token_hash'
  ) OR EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'core' AND table_name = 'compromiso_formularios'
       AND column_name = 'token' AND is_nullable = 'NO'
  ) THEN
    RAISE EXCEPTION 'FALLO 4h: formularios no quedaron con token nullable y token_hash';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'core' AND table_name = 'compromiso_avance_reportes'
       AND column_name = 'propuesta_id'
  ) THEN
    RAISE EXCEPTION 'FALLO 4i: falta propuesta_id en compromiso_avance_reportes';
  END IF;

  RAISE NOTICE 'OK 4 · tablas, restricciones e índices nuevos';
END $$;

-- -----------------------------------------------------------------------------
-- 5 · Vínculos: auto-vínculo y duplicado
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_unidad integer;
  v_a uuid;
  v_b uuid;
BEGIN
  SELECT id INTO v_unidad FROM core.cat_unidades_organicas ORDER BY id LIMIT 1;
  IF v_unidad IS NULL THEN
    RAISE NOTICE 'SKIP 5 · no hay cat_unidades_organicas para probar vínculos';
    RETURN;
  END IF;

  INSERT INTO core.compromisos
    (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
     accion_compromiso, tipo_compromiso, estado_seguimiento_id,
     cadencia_dias, madurez_probatoria, titulo, descripcion_inicial,
     descripcion_actual, es_legado, version)
  VALUES
    ('TEST-114_COMP002', 'accion_sensible', NULL, v_unidad, current_date,
     'Acción sensible B', 'Actividad', 1, 21, 'verbal', 'Acción sensible B',
     'Acción sensible B', 'Acción sensible B', false, 1)
  RETURNING id INTO v_b;

  SELECT id INTO v_a FROM core.compromisos WHERE codigo_compromiso = 'TEST-114_COMP001';
  IF v_a IS NULL THEN
    RAISE NOTICE 'SKIP 5 · no existe el compromiso de prueba A';
    RETURN;
  END IF;

  BEGIN
    INSERT INTO core.compromiso_vinculos (origen_id, destino_id, tipo)
    VALUES (v_a, v_a, 'vinculado_a');
    RAISE EXCEPTION 'FALLO 5a: se permitió un auto-vínculo';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'OK 5a · auto-vínculo rechazado';
  END;

  INSERT INTO core.compromiso_vinculos (origen_id, destino_id, tipo)
  VALUES (v_a, v_b, 'deriva_de');

  BEGIN
    INSERT INTO core.compromiso_vinculos (origen_id, destino_id, tipo)
    VALUES (v_a, v_b, 'deriva_de');
    RAISE EXCEPTION 'FALLO 5b: se permitió un vínculo activo duplicado';
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'OK 5b · vínculo activo duplicado rechazado';
  END;
END $$;

-- -----------------------------------------------------------------------------
-- 6 · RLS, privilegios y vistas
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  n int;
BEGIN
  -- Cortes inmutables: avisa_app solo SELECT/INSERT.
  IF has_table_privilege('avisa_app', 'core.compromiso_actualizaciones', 'UPDATE')
     OR has_table_privilege('avisa_app', 'core.compromiso_actualizaciones', 'DELETE') THEN
    RAISE EXCEPTION 'FALLO 6a: avisa_app tiene UPDATE/DELETE sobre compromiso_actualizaciones';
  END IF;
  IF NOT has_table_privilege('avisa_app', 'core.compromiso_actualizaciones', 'SELECT')
     OR NOT has_table_privilege('avisa_app', 'core.compromiso_actualizaciones', 'INSERT') THEN
    RAISE EXCEPTION 'FALLO 6b: avisa_app no tiene SELECT/INSERT sobre compromiso_actualizaciones';
  END IF;

  -- Sin políticas DELETE en las tablas de extensión.
  SELECT count(*) INTO n
    FROM pg_policies
   WHERE schemaname = 'core'
     AND tablename IN ('compromiso_actualizaciones', 'compromiso_propuestas',
                       'compromiso_conflictos', 'compromiso_vinculos',
                       'compromiso_ia_propuestas')
     AND cmd = 'DELETE';
  IF n <> 0 THEN
    RAISE EXCEPTION 'FALLO 6c: hay % políticas DELETE en tablas que no deben borrar', n;
  END IF;

  -- Restrictiva de servicio público.
  SELECT count(*) INTO n
    FROM pg_policies
   WHERE schemaname = 'core'
     AND policyname = 'r_sin_update_servicio'
     AND tablename IN ('compromisos', 'compromiso_propuestas', 'compromiso_conflictos');
  IF n <> 3 THEN
    RAISE EXCEPTION 'FALLO 6d: r_sin_update_servicio debe existir en 3 tablas, hay %', n;
  END IF;

  -- Catálogo con RLS forzada.
  IF NOT (SELECT relrowsecurity AND relforcerowsecurity
            FROM pg_class
           WHERE oid = 'core.cat_estados_seguimiento'::regclass) THEN
    RAISE EXCEPTION 'FALLO 6e: cat_estados_seguimiento sin RLS forzada';
  END IF;

  -- Vistas.
  IF to_regclass('analytics.vw_compromisos_alertas_actualizacion') IS NULL THEN
    RAISE EXCEPTION 'FALLO 6f: falta analytics.vw_compromisos_alertas_actualizacion';
  END IF;
  IF position('clase' in pg_get_viewdef('analytics.vw_anexo_14_seguimiento_compromisos'::regclass)) = 0 THEN
    RAISE EXCEPTION 'FALLO 6g: la vista del Anexo 14 no filtra por clase';
  END IF;

  -- Registro de migración.
  IF NOT EXISTS (
    SELECT 1 FROM core.migracion_log
     WHERE clave = '114_compromisos_tres_clases'
  ) THEN
    RAISE EXCEPTION 'FALLO 6h: falta la clave 114_compromisos_tres_clases en migracion_log';
  END IF;

  RAISE NOTICE 'OK 6 · RLS, privilegios, vistas y registro';
END $$;

-- -----------------------------------------------------------------------------
-- 7 · Vista de alertas: acción sensible con 22 días y cadencia 21
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_unidad integer;
  v_id uuid;
  v_alerta boolean;
BEGIN
  SELECT id INTO v_unidad FROM core.cat_unidades_organicas ORDER BY id LIMIT 1;
  IF v_unidad IS NULL THEN
    RAISE NOTICE 'SKIP 7 · no hay cat_unidades_organicas para probar la vista';
    RETURN;
  END IF;

  INSERT INTO core.compromisos
    (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
     accion_compromiso, tipo_compromiso, estado_seguimiento_id,
     cadencia_dias, madurez_probatoria, titulo, descripcion_inicial,
     descripcion_actual, es_legado, version, fecha_ultima_actualizacion)
  VALUES
    ('TEST-114_COMP003', 'accion_sensible', NULL, v_unidad, current_date,
     'Acción sensible vencida', 'Actividad', 2, 21, 'verbal',
     'Acción sensible vencida', 'Acción sensible vencida',
     'Acción sensible vencida', false, 1, now() - interval '22 days')
  RETURNING id INTO v_id;

  SELECT alerta_actualizacion INTO v_alerta
    FROM analytics.vw_compromisos_alertas_actualizacion
   WHERE compromiso_id = v_id;

  IF v_alerta IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'FALLO 7a: la vista no marcó alerta para 22 días con cadencia 21 (dio %)', v_alerta;
  END IF;
  RAISE NOTICE 'OK 7 · vista de alertas calcula la cadencia de 21 días';
END $$;

-- -----------------------------------------------------------------------------
-- 8 · La vista del Anexo 14 excluye las clases distintas de compromiso
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_caso uuid;
  v_unidad integer;
  v_mesa uuid;
  v_id uuid;
  n int;
BEGIN
  SELECT id INTO v_caso FROM core.casos ORDER BY id LIMIT 1;
  SELECT id INTO v_unidad FROM core.cat_unidades_organicas ORDER BY id LIMIT 1;
  IF v_caso IS NULL OR v_unidad IS NULL THEN
    RAISE NOTICE 'SKIP 8 · no hay caso/unidad para probar la vista del Anexo 14';
    RETURN;
  END IF;

  INSERT INTO core.mesas_dialogo (codigo, titulo, caso_id, nivel_clasificacion)
  VALUES ('TEST-114-MESA', 'Mesa de prueba 114', v_caso, 2)
  RETURNING id INTO v_mesa;

  INSERT INTO core.compromisos
    (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
     accion_compromiso, tipo_compromiso, estado_seguimiento_id,
     cadencia_meses, titulo, descripcion_inicial, descripcion_actual,
     es_legado, version, mesa_id)
  VALUES
    ('TEST-114_COMP004', 'multisectorial', v_caso, v_unidad, current_date,
     'Multisectorial de prueba', 'Actividad', 1, 1,
     'Multisectorial de prueba', 'Multisectorial de prueba',
     'Multisectorial de prueba', false, 1, v_mesa)
  RETURNING id INTO v_id;

  SELECT count(*) INTO n
    FROM analytics.vw_anexo_14_seguimiento_compromisos
   WHERE codigo_compromiso = 'TEST-114_COMP004';
  IF n <> 0 THEN
    RAISE EXCEPTION 'FALLO 8a: la vista del Anexo 14 incluyó un multisectorial';
  END IF;
  RAISE NOTICE 'OK 8 · la vista del Anexo 14 excluye clases distintas de compromiso';
END $$;

-- -----------------------------------------------------------------------------
-- 9 · chk_compromiso: es_legado, clase y madurez
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_caso uuid;
  v_unidad integer;
  v_mesa uuid;
  v_id uuid;
  v_msg text;
  v_rechazado boolean;
BEGIN
  SELECT id INTO v_caso FROM core.casos ORDER BY id LIMIT 1;
  SELECT id INTO v_unidad FROM core.cat_unidades_organicas ORDER BY id LIMIT 1;
  IF v_caso IS NULL OR v_unidad IS NULL THEN
    RAISE NOTICE 'SKIP 9 · no hay caso/unidad para probar chk_compromiso';
    RETURN;
  END IF;

  -- 9a · Fila legada Cumplido sin fuente: una actualización no efectiva se permite.
  INSERT INTO core.compromisos
    (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
     accion_compromiso, tipo_compromiso, estado_seguimiento_id,
     cadencia_meses, titulo, descripcion_inicial, descripcion_actual,
     es_legado, version)
  VALUES
    ('TEST-114_COMP005', 'compromiso', v_caso, v_unidad, current_date,
     'Compromiso legado cumplido', 'Actividad', 4,
     1, 'Compromiso legado', 'Compromiso legado', 'Compromiso legado',
     true, 1)
  RETURNING id INTO v_id;

  UPDATE core.compromisos SET priorizado = true WHERE id = v_id;
  RAISE NOTICE 'OK 9a · fila legada Cumplido permite actualización no efectiva';

  -- 9b · Primera actualización efectiva de la fila legada sin fuente se rechaza.
  v_rechazado := false;
  BEGIN
    UPDATE core.compromisos
       SET titulo = 'Cambio efectivo sin fuente'
     WHERE id = v_id;
  EXCEPTION WHEN others THEN
    v_rechazado := true;
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 9b: la primera actualización efectiva de un legado Cumplido sin fuente fue permitida';
  END IF;
  IF position('fuente' in lower(v_msg)) = 0 THEN
    RAISE EXCEPTION 'FALLO 9b: rechazo inesperado: %', v_msg;
  END IF;
  RAISE NOTICE 'OK 9b · primera actualización efectiva de legado exige fuente';

  -- 9c · Acción sensible Cumplido con madurez verbal/borrador sin fuente: permitida.
  INSERT INTO core.compromisos
    (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
     accion_compromiso, tipo_compromiso, estado_seguimiento_id,
     cadencia_dias, madurez_probatoria, titulo, descripcion_inicial,
     descripcion_actual, es_legado, version)
  VALUES
    ('TEST-114_COMP006', 'accion_sensible', NULL, v_unidad, current_date,
     'Acción sensible verbal cumplida', 'Actividad', 4,
     21, 'verbal', 'Acción sensible verbal', 'Acción sensible verbal',
     'Acción sensible verbal', false, 1);

  INSERT INTO core.compromisos
    (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
     accion_compromiso, tipo_compromiso, estado_seguimiento_id,
     cadencia_dias, madurez_probatoria, titulo, descripcion_inicial,
     descripcion_actual, es_legado, version)
  VALUES
    ('TEST-114_COMP007', 'accion_sensible', NULL, v_unidad, current_date,
     'Acción sensible borrador cumplida', 'Actividad', 4,
     21, 'borrador', 'Acción sensible borrador', 'Acción sensible borrador',
     'Acción sensible borrador', false, 1);
  RAISE NOTICE 'OK 9c · acción sensible cumplido con verbal/borrador sin fuente permitida';

  -- 9d · Acción sensible con_evidencia sin fuente: rechazada.
  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromisos
      (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
       accion_compromiso, tipo_compromiso, estado_seguimiento_id,
       cadencia_dias, madurez_probatoria, titulo, descripcion_inicial,
       descripcion_actual, es_legado, version)
    VALUES
      ('TEST-114_COMP008', 'accion_sensible', NULL, v_unidad, current_date,
       'Acción sensible con evidencia sin fuente', 'Actividad', 2,
       21, 'con_evidencia', 'Acción sensible con evidencia',
       'Acción sensible con evidencia', 'Acción sensible con evidencia',
       false, 1);
  EXCEPTION WHEN others THEN
    v_rechazado := true;
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 9d: acción sensible con_evidencia sin fuente fue permitida';
  END IF;
  IF position('fuente' in lower(v_msg)) = 0 THEN
    RAISE EXCEPTION 'FALLO 9d: rechazo inesperado: %', v_msg;
  END IF;
  RAISE NOTICE 'OK 9d · acción sensible con_evidencia sin fuente rechazada';

  -- 9e · Compromiso Cumplido sin fuente: rechazado.
  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromisos
      (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
       accion_compromiso, tipo_compromiso, estado_seguimiento_id,
       cadencia_meses, titulo, descripcion_inicial, descripcion_actual,
       es_legado, version)
    VALUES
      ('TEST-114_COMP009', 'compromiso', v_caso, v_unidad, current_date,
       'Compromiso cumplido sin fuente', 'Actividad', 4,
       1, 'Compromiso cumplido sin fuente', 'Compromiso cumplido sin fuente',
       'Compromiso cumplido sin fuente', false, 1);
  EXCEPTION WHEN others THEN
    v_rechazado := true;
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 9e: compromiso cumplido sin fuente fue permitido';
  END IF;
  IF position('fuente' in lower(v_msg)) = 0 THEN
    RAISE EXCEPTION 'FALLO 9e: rechazo inesperado: %', v_msg;
  END IF;
  RAISE NOTICE 'OK 9e · compromiso cumplido sin fuente rechazado';

  -- 9f · Multisectorial Cumplido sin fuente: rechazado.
  INSERT INTO core.mesas_dialogo (codigo, titulo, caso_id, nivel_clasificacion)
  VALUES ('TEST-114-MESA2', 'Mesa de prueba 114 bis', v_caso, 2)
  RETURNING id INTO v_mesa;

  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromisos
      (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
       accion_compromiso, tipo_compromiso, estado_seguimiento_id,
       cadencia_meses, titulo, descripcion_inicial, descripcion_actual,
       es_legado, version, mesa_id)
    VALUES
      ('TEST-114_COMP010', 'multisectorial', v_caso, v_unidad, current_date,
       'Multisectorial cumplido sin fuente', 'Actividad', 4,
       1, 'Multisectorial cumplido sin fuente',
       'Multisectorial cumplido sin fuente',
       'Multisectorial cumplido sin fuente', false, 1, v_mesa);
  EXCEPTION WHEN others THEN
    v_rechazado := true;
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 9f: multisectorial cumplido sin fuente fue permitido';
  END IF;
  IF position('fuente' in lower(v_msg)) = 0 THEN
    RAISE EXCEPTION 'FALLO 9f: rechazo inesperado: %', v_msg;
  END IF;
  RAISE NOTICE 'OK 9f · multisectorial cumplido sin fuente rechazado';
END $$;

-- -----------------------------------------------------------------------------
-- 10 · Trigger de conflicto: propuesta_ids se actualiza al reutilizar conflicto
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_caso uuid;
  v_unidad integer;
  v_compromiso uuid := '11400000-0000-0000-0000-000000000001';
  v_conflicto uuid := '11400000-0000-0000-0000-000000000002';
BEGIN
  SELECT id INTO v_caso FROM core.casos ORDER BY id LIMIT 1;
  SELECT id INTO v_unidad FROM core.cat_unidades_organicas ORDER BY id LIMIT 1;
  IF v_caso IS NULL OR v_unidad IS NULL THEN
    RAISE NOTICE 'SKIP 10 · no hay caso/unidad para probar el trigger de conflicto';
    RETURN;
  END IF;

  INSERT INTO core.compromisos
    (id, codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
     accion_compromiso, tipo_compromiso, estado_seguimiento_id,
     cadencia_meses, titulo, descripcion_inicial, descripcion_actual,
     es_legado, version)
  VALUES
    (v_compromiso, 'TEST-114_COMP011', 'compromiso', v_caso, v_unidad,
     current_date, 'Compromiso para conflicto', 'Actividad', 1,
     1, 'Compromiso conflicto', 'Compromiso conflicto',
     'Compromiso conflicto', false, 1);

  INSERT INTO core.compromiso_conflictos
    (id, compromiso_id, propuesta_ids, tipo, resumen, estado, nivel_clasificacion)
  VALUES
    (v_conflicto, v_compromiso, '{}'::uuid[], 'contradiccion',
     'Conflicto de prueba 114', 'abierto', 2);
END $$;

-- Se inserta la propuesta como `servicio_agente` (rol público) para comprobar
-- que el trigger SECURITY DEFINER actualiza el conflicto pese a la RLS.
SET LOCAL ROLE avisa_app;
SELECT set_config('app.rol_codigo', 'servicio_agente', true);

DO $$
DECLARE
  v_compromiso uuid := '11400000-0000-0000-0000-000000000001';
  v_conflicto uuid := '11400000-0000-0000-0000-000000000002';
  v_propuesta uuid := '11400000-0000-0000-0000-000000000003';
BEGIN
  INSERT INTO core.compromiso_propuestas
    (id, compromiso_id, area_texto, propuesta, estado, conflicto_id,
     nivel_clasificacion)
  VALUES
    (v_propuesta, v_compromiso, 'Área de prueba',
     '{"descripcionActual":"Propuesta"}'::jsonb,
     'conflicto', v_conflicto, 2);
END $$;

RESET ROLE;
SELECT set_config('app.rol_codigo', 'administrador', true);

DO $$
DECLARE
  v_conflicto uuid := '11400000-0000-0000-0000-000000000002';
  v_propuesta uuid := '11400000-0000-0000-0000-000000000003';
  v_ids uuid[];
BEGIN
  SELECT propuesta_ids INTO v_ids
    FROM core.compromiso_conflictos
   WHERE id = v_conflicto;
  IF NOT (v_propuesta = ANY(coalesce(v_ids, '{}'::uuid[]))) THEN
    RAISE EXCEPTION 'FALLO 10a: el trigger no agregó la propuesta % a propuesta_ids (%)', v_propuesta, v_ids;
  END IF;
  RAISE NOTICE 'OK 10 · trigger de conflicto agrega propuesta_ids como servicio_agente';
END $$;

ROLLBACK;

\echo ''
\echo '=== TEST 114 OK ==='
