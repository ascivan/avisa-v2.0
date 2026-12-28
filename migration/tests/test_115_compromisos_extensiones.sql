-- =============================================================================
--  Test 115 · Compromisos: extensiones de gobernanza, diálogo y rendición
--
--  Cómo se ejecuta (después de aplicar migration/115_compromisos_extensiones.sql):
--    psql -v ON_ERROR_STOP=1 -f migration/tests/test_115_compromisos_extensiones.sql
--
--  Todo ocurre en una transacción que termina en ROLLBACK. Criterio de éxito:
--  ninguna excepción y ninguna línea "FALLO".
-- =============================================================================

\set ON_ERROR_STOP on
\echo ''
\echo '=== TEST 115 · Compromisos: extensiones de gobernanza ==='

BEGIN;

SELECT set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

-- -----------------------------------------------------------------------------
-- 0 · Columnas y restricciones nuevas en core.compromisos
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n
    FROM information_schema.columns
   WHERE table_schema = 'core'
     AND table_name = 'compromisos'
     AND column_name IN (
       'respaldo_directivo', 'requerimiento_oficio', 'requerimiento_fecha',
       'requerimiento_destinatario', 'causa_raiz', 'medida_preventiva',
       'riesgo_recurrencia', 'proxima_revision_recurrencia',
       'resultados_intangibles', 'evidencia_recepcion_social',
       'expectativa_confianza', 'percepcion_actores',
       'percepcion_actores_nota', 'legitimidad_territorial'
     );
  IF n <> 14 THEN
    RAISE EXCEPTION 'FALLO 0a: se esperaban 14 columnas nuevas en core.compromisos, hay %', n;
  END IF;

  SELECT count(*) INTO n
    FROM pg_constraint
   WHERE conrelid = 'core.compromisos'::regclass
     AND conname IN (
       'chk_compromisos_respaldo_directivo',
       'chk_compromisos_riesgo_recurrencia',
       'chk_compromisos_expectativa_confianza',
       'chk_compromisos_percepcion_actores',
       'chk_compromisos_legitimidad_territorial'
     );
  IF n <> 5 THEN
    RAISE EXCEPTION 'FALLO 0b: se esperaban 5 restricciones nuevas en core.compromisos, hay %', n;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'core' AND table_name = 'compromisos'
       AND column_name = 'respaldo_directivo'
       AND column_default LIKE '''ninguno''%'
  ) THEN
    RAISE EXCEPTION 'FALLO 0c: respaldo_directivo debe tener default ''ninguno''';
  END IF;

  RAISE NOTICE 'OK 0 · columnas y restricciones de core.compromisos';
END $$;

-- -----------------------------------------------------------------------------
-- 1 · Modo del formulario público
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'core' AND table_name = 'compromiso_formularios'
       AND column_name = 'modo'
  ) THEN
    RAISE EXCEPTION 'FALLO 1a: falta core.compromiso_formularios.modo';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'core.compromiso_formularios'::regclass
       AND conname = 'chk_compromiso_formularios_modo'
  ) THEN
    RAISE EXCEPTION 'FALLO 1b: falta chk_compromiso_formularios_modo';
  END IF;
  RAISE NOTICE 'OK 1 · modo del formulario público';
END $$;

-- -----------------------------------------------------------------------------
-- 2 · Tablas, índices y feature flags
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  n int;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'compromiso_escalamientos',
    'compromiso_sesiones_mediacion',
    'compromiso_sesion_posiciones',
    'compromiso_sesion_acuerdos',
    'compromiso_sesion_consentimientos',
    'compromiso_devoluciones',
    'compromiso_sensemaking',
    'compromiso_percepciones',
    'compromiso_actor_vinculo',
    'feature_flags'
  ]
  LOOP
    IF to_regclass('core.' || t) IS NULL THEN
      RAISE EXCEPTION 'FALLO 2a: falta la tabla core.%', t;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
     WHERE schemaname = 'core'
       AND indexname = 'ux_compromiso_actor_vinculo_activo'
  ) THEN
    RAISE EXCEPTION 'FALLO 2b: falta ux_compromiso_actor_vinculo_activo';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
     WHERE schemaname = 'core'
       AND indexname = 'ix_compromiso_escalamientos_compromiso'
  ) THEN
    RAISE EXCEPTION 'FALLO 2c: falta ix_compromiso_escalamientos_compromiso';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'core' AND table_name = 'compromiso_escalamientos'
       AND column_name = 'fecha' AND data_type = 'date'
  ) THEN
    RAISE EXCEPTION 'FALLO 2c2: falta core.compromiso_escalamientos.fecha (date)';
  END IF;

  SELECT count(*) INTO n
    FROM information_schema.columns
   WHERE table_schema = 'core' AND table_name = 'compromiso_sesiones_mediacion'
     AND column_name IN ('hora', 'lugar');
  IF n <> 2 THEN
    RAISE EXCEPTION 'FALLO 2c3: faltan columnas hora/lugar en compromiso_sesiones_mediacion, hay %', n;
  END IF;

  SELECT count(*) INTO n
    FROM core.feature_flags
   WHERE codigo IN (
     'nucleo_compromisos', 'nucleo_acciones_sensibles',
     'nucleo_multisectoriales', 'ia_chat', 'enlaces_externos',
     'alertas_21_dias', 'escalamientos', 'sesiones_mediacion',
     'devolucion_actores', 'sensemaking', 'percepcion_actores',
     'vinculo_actores', 'tendencia_clima', 'rendicion_cuentas',
     'descripcion_inicial_ia', 'formulario_minimo', 'flujo_interno'
   );
  IF n <> 17 THEN
    RAISE EXCEPTION 'FALLO 2d: se esperaban 17 feature flags, hay %', n;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM core.feature_flags
     WHERE codigo = 'nucleo_compromisos' AND es_extension = false AND activo = true
  ) THEN
    RAISE EXCEPTION 'FALLO 2e: nucleo_compromisos debe ser núcleo activo';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM core.feature_flags
     WHERE codigo = 'ia_chat' AND es_extension = true AND activo = true
  ) THEN
    RAISE EXCEPTION 'FALLO 2f: ia_chat debe ser extensión activa';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM core.feature_flags
     WHERE codigo = 'flujo_interno' AND es_extension = true AND activo = true
  ) THEN
    RAISE EXCEPTION 'FALLO 2g: flujo_interno debe ser extensión activa';
  END IF;

  RAISE NOTICE 'OK 2 · tablas, índices y feature flags';
END $$;

-- -----------------------------------------------------------------------------
-- 3 · RLS, políticas y privilegios
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  n int;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'compromiso_escalamientos',
    'compromiso_sesiones_mediacion',
    'compromiso_sesion_posiciones',
    'compromiso_sesion_acuerdos',
    'compromiso_sesion_consentimientos',
    'compromiso_devoluciones',
    'compromiso_sensemaking',
    'compromiso_percepciones',
    'compromiso_actor_vinculo',
    'feature_flags'
  ]
  LOOP
    IF NOT (SELECT relrowsecurity AND relforcerowsecurity
              FROM pg_class WHERE oid = ('core.' || t)::regclass) THEN
      RAISE EXCEPTION 'FALLO 3a: core.% sin RLS forzada', t;
    END IF;
  END LOOP;

  SELECT count(*) INTO n
    FROM pg_policies
   WHERE schemaname = 'core'
     AND tablename IN (
       'compromiso_escalamientos', 'compromiso_sesiones_mediacion',
       'compromiso_sesion_posiciones', 'compromiso_sesion_acuerdos',
       'compromiso_sesion_consentimientos', 'compromiso_devoluciones',
       'compromiso_sensemaking', 'compromiso_percepciones',
       'compromiso_actor_vinculo', 'feature_flags'
     )
     AND cmd = 'DELETE';
  IF n <> 0 THEN
    RAISE EXCEPTION 'FALLO 3b: hay % políticas DELETE en tablas de extensión', n;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'core'
       AND tablename = 'compromiso_percepciones'
       AND policyname = 'r_sin_update_servicio'
  ) THEN
    RAISE EXCEPTION 'FALLO 3c: falta r_sin_update_servicio en compromiso_percepciones';
  END IF;

  FOREACH t IN ARRAY ARRAY[
    'compromiso_escalamientos',
    'compromiso_sesiones_mediacion',
    'compromiso_sesion_posiciones',
    'compromiso_sesion_acuerdos',
    'compromiso_sesion_consentimientos',
    'compromiso_devoluciones',
    'compromiso_sensemaking',
    'compromiso_percepciones',
    'compromiso_actor_vinculo',
    'feature_flags'
  ]
  LOOP
    IF NOT has_table_privilege('avisa_app', 'core.' || t, 'SELECT')
       OR NOT has_table_privilege('avisa_app', 'core.' || t, 'INSERT')
       OR NOT has_table_privilege('avisa_app', 'core.' || t, 'UPDATE') THEN
      RAISE EXCEPTION 'FALLO 3d: avisa_app sin SELECT/INSERT/UPDATE en core.%', t;
    END IF;
    IF has_table_privilege('avisa_app', 'core.' || t, 'DELETE') THEN
      RAISE EXCEPTION 'FALLO 3e: avisa_app tiene DELETE en core.%', t;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM core.migracion_log
     WHERE clave = '115_compromisos_extensiones'
  ) THEN
    RAISE EXCEPTION 'FALLO 3f: falta la clave 115_compromisos_extensiones en migracion_log';
  END IF;

  RAISE NOTICE 'OK 3 · RLS, políticas, privilegios y registro';
END $$;

-- -----------------------------------------------------------------------------
-- 4 · Inserción de un compromiso con las columnas nuevas y validación de CHECK
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_unidad integer;
  v_compromiso uuid;
  v_rechazado boolean;
BEGIN
  SELECT id INTO v_unidad FROM core.cat_unidades_organicas ORDER BY id LIMIT 1;
  IF v_unidad IS NULL THEN
    RAISE NOTICE 'SKIP 4 · no hay cat_unidades_organicas';
    RETURN;
  END IF;

  INSERT INTO core.compromisos
    (id, codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
     accion_compromiso, tipo_compromiso, estado_seguimiento_id,
     cadencia_dias, madurez_probatoria, titulo, descripcion_inicial,
     descripcion_actual, es_legado, version,
     respaldo_directivo, requerimiento_oficio, requerimiento_fecha,
     requerimiento_destinatario, causa_raiz, medida_preventiva,
     riesgo_recurrencia, proxima_revision_recurrencia,
     resultados_intangibles, evidencia_recepcion_social,
     expectativa_confianza, percepcion_actores, percepcion_actores_nota,
     legitimidad_territorial)
  VALUES
    ('11500000-0000-0000-0000-000000000001', 'TEST-115_COMP001',
     'accion_sensible', NULL, v_unidad, current_date,
     'Acción sensible de prueba 115', 'Actividad', 2,
     21, 'verbal', 'Acción sensible 115', 'Acción sensible 115',
     'Acción sensible 115', false, 1,
     'alta_direccion', 'OFICIO-115', current_date,
     'Alta Dirección', 'Causa raíz', 'Medida preventiva',
     'alto', current_date + 30,
     'Confianza recuperada', 'Acta de reunión',
     'alta', 'favorable', 'Nota de percepción',
     'alta')
  RETURNING id INTO v_compromiso;

  IF v_compromiso IS NULL THEN
    RAISE EXCEPTION 'FALLO 4a: no se insertó el compromiso de prueba';
  END IF;
  RAISE NOTICE 'OK 4a · compromiso con columnas nuevas insertado';

  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromisos
      (codigo_compromiso, clase, caso_id, unidad_responsable_id, fecha_inicio,
       accion_compromiso, tipo_compromiso, estado_seguimiento_id,
       cadencia_dias, madurez_probatoria, titulo, descripcion_inicial,
       descripcion_actual, es_legado, version, respaldo_directivo)
    VALUES
      ('TEST-115_COMP002', 'accion_sensible', NULL, v_unidad, current_date,
       'Acción sensible inválida', 'Actividad', 2,
       21, 'verbal', 'Acción sensible inválida', 'Acción sensible inválida',
       'Acción sensible inválida', false, 1, 'invalido');
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 4b: se permitió un respaldo_directivo inválido';
  END IF;
  RAISE NOTICE 'OK 4b · CHECK de respaldo_directivo rechaza valores inválidos';
END $$;

-- -----------------------------------------------------------------------------
-- 5 · Inserción en las tablas nuevas
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_unidad integer;
  v_compromiso uuid;
  v_sesion uuid;
  v_actor uuid;
  v_percepcion uuid;
  n int;
BEGIN
  SELECT id INTO v_unidad FROM core.cat_unidades_organicas ORDER BY id LIMIT 1;
  SELECT id INTO v_compromiso FROM core.compromisos
   WHERE codigo_compromiso = 'TEST-115_COMP001';
  IF v_unidad IS NULL OR v_compromiso IS NULL THEN
    RAISE NOTICE 'SKIP 5 · falta compromiso o unidad de prueba';
    RETURN;
  END IF;

  INSERT INTO core.compromiso_escalamientos
    (compromiso_id, motivo, destinatario, oficio, fecha, nivel, estado,
     nivel_clasificacion)
  VALUES
    (v_compromiso, 'Bloqueo recurrente', 'Alta Dirección', 'OFICIO-115',
     current_date, 'alta_direccion', 'registrado', 2);

  INSERT INTO core.compromiso_sesiones_mediacion
    (compromiso_id, titulo, fecha, hora, lugar, agenda, estado,
     nivel_clasificacion)
  VALUES
    (v_compromiso, 'Sesión de mediación 115', now(), '10:30',
     'Sala de reuniones OAIPCS', 'Agenda de prueba', 'convocada', 2)
  RETURNING id INTO v_sesion;

  INSERT INTO core.compromiso_sesion_posiciones
    (sesion_id, area_id, posicion, restriccion, nivel_clasificacion)
  VALUES
    (v_sesion, v_unidad, 'Posición de prueba', 'Restricción de prueba', 2);

  INSERT INTO core.compromiso_sesion_acuerdos
    (sesion_id, descripcion, estado, nivel_clasificacion)
  VALUES
    (v_sesion, 'Acuerdo de prueba', 'acordado', 2);

  INSERT INTO core.compromiso_sesion_consentimientos
    (sesion_id, area_id, estado, nivel_clasificacion)
  VALUES
    (v_sesion, v_unidad, 'confirmado', 2);

  INSERT INTO core.compromiso_devoluciones
    (compromiso_id, destinatario, canal, mensaje, estado, nivel_clasificacion)
  VALUES
    (v_compromiso, 'Líderes locales', 'reunion', 'Mensaje de devolución',
     'enviado', 2);

  INSERT INTO core.compromiso_sensemaking
    (compromiso_id, nota, que_entendio, estado, nivel_clasificacion)
  VALUES
    (v_compromiso, 'Nota de entendimiento', 'Se entendió el acuerdo',
     'pendiente', 2);

  INSERT INTO core.compromiso_percepciones
    (compromiso_id, actor_nombre, origen, percepcion, expectativa_confianza,
     nota, nivel_clasificacion)
  VALUES
    (v_compromiso, 'Actor de prueba', 'interno', 'favorable', 'alta',
     'Percepción de prueba', 2)
  RETURNING id INTO v_percepcion;

  SELECT actor_uid INTO v_actor FROM core.actores ORDER BY actor_uid LIMIT 1;
  IF v_actor IS NOT NULL THEN
    INSERT INTO core.compromiso_actor_vinculo
      (compromiso_id, actor_id, rol, expectativa_confianza, nivel_clasificacion)
    VALUES
      (v_compromiso, v_actor, 'actor_local', 'alta', 2);
  ELSE
    RAISE NOTICE 'SKIP 5 · no hay actores para probar compromiso_actor_vinculo';
  END IF;

  SELECT count(*) INTO n
    FROM core.compromiso_escalamientos WHERE compromiso_id = v_compromiso;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 5a: escalamientos esperados 1, hay %', n;
  END IF;

  SELECT count(*) INTO n
    FROM core.compromiso_escalamientos
   WHERE compromiso_id = v_compromiso
     AND fecha = current_date;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 5a2: la fecha del escalamiento no se persistió';
  END IF;

  SELECT count(*) INTO n
    FROM core.compromiso_sesiones_mediacion
   WHERE id = v_sesion
     AND hora = '10:30'
     AND lugar = 'Sala de reuniones OAIPCS';
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 5a3: hora/lugar de la sesión no se persistieron';
  END IF;

  SELECT count(*) INTO n
    FROM core.compromiso_sesion_posiciones WHERE sesion_id = v_sesion;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 5b: posiciones esperadas 1, hay %', n;
  END IF;

  SELECT count(*) INTO n
    FROM core.compromiso_sesion_acuerdos WHERE sesion_id = v_sesion;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 5c: acuerdos esperados 1, hay %', n;
  END IF;

  SELECT count(*) INTO n
    FROM core.compromiso_sesion_consentimientos WHERE sesion_id = v_sesion;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 5d: consentimientos esperados 1, hay %', n;
  END IF;

  SELECT count(*) INTO n
    FROM core.compromiso_devoluciones WHERE compromiso_id = v_compromiso;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 5e: devoluciones esperadas 1, hay %', n;
  END IF;

  SELECT count(*) INTO n
    FROM core.compromiso_sensemaking WHERE compromiso_id = v_compromiso;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 5f: notas de sensemaking esperadas 1, hay %', n;
  END IF;

  SELECT count(*) INTO n
    FROM core.compromiso_percepciones WHERE compromiso_id = v_compromiso;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 5g: percepciones esperadas 1, hay %', n;
  END IF;

  SELECT count(*) INTO n
    FROM core.compromisos
   WHERE id = v_compromiso
     AND percepcion_actores = 'favorable'
     AND expectativa_confianza = 'alta';
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 5h: el trigger no actualizó el resumen de percepción';
  END IF;

  RAISE NOTICE 'OK 5 · inserción en tablas de extensión y trigger de resumen';
END $$;

-- -----------------------------------------------------------------------------
-- 6 · Rol público: puede insertar percepción, no puede actualizarla
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM core.compromisos
     WHERE id = '11500000-0000-0000-0000-000000000001'
  ) THEN
    RAISE NOTICE 'SKIP 6 · falta compromiso de prueba';
  END IF;
END $$;

SET LOCAL ROLE avisa_app;
SELECT set_config('app.rol_codigo', 'servicio_agente', true);

INSERT INTO core.compromiso_percepciones
  (id, compromiso_id, actor_nombre, origen, percepcion, nivel_clasificacion)
VALUES
  ('11500000-0000-0000-0000-000000000002',
   '11500000-0000-0000-0000-000000000001',
   'Actor público', 'publico', 'neutra', 2);

DO $$
DECLARE
  v_filas int := 0;
BEGIN
  BEGIN
    UPDATE core.compromiso_percepciones
       SET nota = 'Intento de actualización pública'
     WHERE id = '11500000-0000-0000-0000-000000000002';
    GET DIAGNOSTICS v_filas = ROW_COUNT;
  EXCEPTION WHEN others THEN
    v_filas := 0;
  END;
  IF v_filas > 0 THEN
    RAISE EXCEPTION 'FALLO 6a: servicio_agente pudo actualizar una percepción';
  END IF;
END $$;

RESET ROLE;
SELECT set_config('app.rol_codigo', 'administrador', true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM core.compromiso_percepciones
     WHERE id = '11500000-0000-0000-0000-000000000002'
  ) THEN
    RAISE EXCEPTION 'FALLO 6b: no se insertó la percepción pública';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM core.compromisos
     WHERE id = '11500000-0000-0000-0000-000000000001'
       AND percepcion_actores = 'neutra'
  ) THEN
    RAISE EXCEPTION 'FALLO 6c: el trigger público no actualizó el resumen';
  END IF;
  RAISE NOTICE 'OK 6 · servicio_agente inserta percepción pero no la actualiza';
END $$;

-- -----------------------------------------------------------------------------
-- 7 · Formulario público: modo minimo y rechazo de modo inválido
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_rechazado boolean;
BEGIN
  INSERT INTO core.compromiso_formularios (token, titulo, modo)
  VALUES ('TEST-115-TOKEN', 'Formulario mínimo 115', 'minimo');

  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_formularios (token, titulo, modo)
    VALUES ('TEST-115-TOKEN2', 'Formulario inválido 115', 'otro');
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 7a: se permitió un modo de formulario inválido';
  END IF;
  RAISE NOTICE 'OK 7 · modo del formulario público';
END $$;

-- -----------------------------------------------------------------------------
-- 8 · Restricciones de tablas nuevas, índice único activo y feature flags
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_unidad integer;
  v_compromiso uuid;
  v_sesion uuid;
  v_actor uuid;
  v_rechazado boolean;
  n int;
BEGIN
  SELECT id INTO v_unidad FROM core.cat_unidades_organicas ORDER BY id LIMIT 1;
  SELECT id INTO v_compromiso FROM core.compromisos
   WHERE codigo_compromiso = 'TEST-115_COMP001';
  IF v_unidad IS NULL OR v_compromiso IS NULL THEN
    RAISE NOTICE 'SKIP 8 · falta compromiso o unidad de prueba';
    RETURN;
  END IF;

  -- Escalamiento: nivel y estado inválidos
  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_escalamientos
      (compromiso_id, motivo, nivel, nivel_clasificacion)
    VALUES (v_compromiso, 'Nivel inválido', 'otro', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8a: se permitió un nivel de escalamiento inválido';
  END IF;

  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_escalamientos
      (compromiso_id, motivo, estado, nivel_clasificacion)
    VALUES (v_compromiso, 'Estado inválido', 'otro', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8b: se permitió un estado de escalamiento inválido';
  END IF;

  -- Devolución: canal y estado inválidos
  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_devoluciones
      (compromiso_id, canal, nivel_clasificacion)
    VALUES (v_compromiso, 'paloma', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8c: se permitió un canal de devolución inválido';
  END IF;

  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_devoluciones
      (compromiso_id, estado, nivel_clasificacion)
    VALUES (v_compromiso, 'perdido', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8d: se permitió un estado de devolución inválido';
  END IF;

  -- Sensemaking: estado inválido
  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_sensemaking
      (compromiso_id, nota, estado, nivel_clasificacion)
    VALUES (v_compromiso, 'Nota inválida', 'otro', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8e: se permitió un estado de sensemaking inválido';
  END IF;

  -- Percepción: origen y percepción inválidos
  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_percepciones
      (compromiso_id, origen, percepcion, nivel_clasificacion)
    VALUES (v_compromiso, 'otro', 'favorable', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8f: se permitió un origen de percepción inválido';
  END IF;

  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_percepciones
      (compromiso_id, origen, percepcion, nivel_clasificacion)
    VALUES (v_compromiso, 'interno', 'otro', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8g: se permitió una percepción inválida';
  END IF;

  -- Sesión, consentimiento, posición y acuerdo
  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_sesiones_mediacion
      (compromiso_id, estado, nivel_clasificacion)
    VALUES (v_compromiso, 'otro', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8h: se permitió un estado de sesión inválido';
  END IF;

  INSERT INTO core.compromiso_sesiones_mediacion
    (compromiso_id, estado, nivel_clasificacion)
  VALUES (v_compromiso, 'convocada', 2)
  RETURNING id INTO v_sesion;

  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_sesion_consentimientos
      (sesion_id, area_id, estado, nivel_clasificacion)
    VALUES (v_sesion, v_unidad, 'otro', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8i: se permitió un estado de consentimiento inválido';
  END IF;

  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_sesion_posiciones
      (sesion_id, posicion, nivel_clasificacion)
    VALUES (v_sesion, 'Sin área', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8j: se permitió una posición sin área';
  END IF;

  v_rechazado := false;
  BEGIN
    INSERT INTO core.compromiso_sesion_acuerdos
      (sesion_id, descripcion, estado, nivel_clasificacion)
    VALUES (v_sesion, 'Acuerdo inválido', 'otro', 2);
  EXCEPTION WHEN check_violation THEN
    v_rechazado := true;
  END;
  IF NOT v_rechazado THEN
    RAISE EXCEPTION 'FALLO 8k: se permitió un estado de acuerdo inválido';
  END IF;

  -- Actor vinculado: rol inválido y unicidad del vínculo activo
  SELECT actor_uid INTO v_actor FROM core.actores ORDER BY actor_uid LIMIT 1;
  IF v_actor IS NOT NULL THEN
    v_rechazado := false;
    BEGIN
      INSERT INTO core.compromiso_actor_vinculo
        (compromiso_id, actor_id, rol, nivel_clasificacion)
      VALUES (v_compromiso, v_actor, 'invalido', 2);
    EXCEPTION WHEN check_violation THEN
      v_rechazado := true;
    END;
    IF NOT v_rechazado THEN
      RAISE EXCEPTION 'FALLO 8l: se permitió un rol de actor inválido';
    END IF;

    v_rechazado := false;
    BEGIN
      INSERT INTO core.compromiso_actor_vinculo
        (compromiso_id, actor_id, rol, nivel_clasificacion)
      VALUES (v_compromiso, v_actor, 'actor_local', 2);
    EXCEPTION WHEN unique_violation THEN
      v_rechazado := true;
    END;
    IF NOT v_rechazado THEN
      RAISE EXCEPTION 'FALLO 8m: se permitió un vínculo activo duplicado';
    END IF;

    UPDATE core.compromiso_actor_vinculo
       SET anulado_en = now()
     WHERE compromiso_id = v_compromiso
       AND actor_id = v_actor
       AND rol = 'actor_local'
       AND anulado_en IS NULL;
    INSERT INTO core.compromiso_actor_vinculo
      (compromiso_id, actor_id, rol, nivel_clasificacion)
    VALUES (v_compromiso, v_actor, 'actor_local', 2);
    SELECT count(*) INTO n
      FROM core.compromiso_actor_vinculo
     WHERE compromiso_id = v_compromiso
       AND actor_id = v_actor
       AND rol = 'actor_local'
       AND anulado_en IS NULL;
    IF n <> 1 THEN
      RAISE EXCEPTION 'FALLO 8n: el índice único activo no permitió recrear el vínculo';
    END IF;
  ELSE
    RAISE NOTICE 'SKIP 8 · no hay actores para probar vínculo';
  END IF;

  -- Trigger de percepción actualiza expectativa_confianza
  INSERT INTO core.compromiso_percepciones
    (compromiso_id, actor_nombre, origen, percepcion, expectativa_confianza,
     nivel_clasificacion)
  VALUES (v_compromiso, 'Actor expectativa', 'interno', 'neutra', 'baja', 2);
  SELECT count(*) INTO n
    FROM core.compromisos
   WHERE id = v_compromiso
     AND percepcion_actores = 'neutra'
     AND expectativa_confianza = 'baja';
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 8o: el trigger no actualizó expectativa_confianza';
  END IF;

  -- Formulario: modo por defecto completo
  INSERT INTO core.compromiso_formularios (token, titulo)
  VALUES ('TEST-115-TOKEN3', 'Formulario por defecto');
  SELECT count(*) INTO n
    FROM core.compromiso_formularios
   WHERE token = 'TEST-115-TOKEN3' AND modo = 'completo';
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALLO 8p: el modo por defecto del formulario no es completo';
  END IF;

  -- Feature flags: políticas de lectura y escritura
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'core' AND tablename = 'feature_flags'
       AND policyname = 'p_select'
  ) THEN
    RAISE EXCEPTION 'FALLO 8q: falta p_select en feature_flags';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'core' AND tablename = 'feature_flags'
       AND policyname = 'p_insert'
  ) THEN
    RAISE EXCEPTION 'FALLO 8r: falta p_insert en feature_flags';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'core' AND tablename = 'feature_flags'
       AND policyname = 'p_update'
  ) THEN
    RAISE EXCEPTION 'FALLO 8s: falta p_update en feature_flags';
  END IF;

  RAISE NOTICE 'OK 8 · restricciones, índice único, trigger y feature flags';
END $$;

-- -----------------------------------------------------------------------------
-- 9 · Rol público: no puede escribir feature flags
-- -----------------------------------------------------------------------------
SET LOCAL ROLE avisa_app;
SELECT set_config('app.rol_codigo', 'servicio_agente', true);

DO $$
DECLARE
  v_filas int := 0;
BEGIN
  BEGIN
    UPDATE core.feature_flags
       SET activo = false
     WHERE codigo = 'ia_chat';
    GET DIAGNOSTICS v_filas = ROW_COUNT;
  EXCEPTION WHEN others THEN
    v_filas := 0;
  END;
  IF v_filas > 0 THEN
    RAISE EXCEPTION 'FALLO 9a: servicio_agente pudo actualizar feature_flags';
  END IF;
END $$;

RESET ROLE;
SELECT set_config('app.rol_codigo', 'administrador', true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM core.feature_flags
     WHERE codigo = 'ia_chat' AND activo = true
  ) THEN
    RAISE EXCEPTION 'FALLO 9b: el feature flag ia_chat cambió de estado';
  END IF;
  RAISE NOTICE 'OK 9 · servicio_agente no puede escribir feature_flags';
END $$;

ROLLBACK;

\echo ''
\echo '=== TEST 115 OK ==='
