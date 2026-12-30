# Estado de las migraciones en Neon

> Última verificación: **30/12/2026**, contra `core.migracion_log` de la base
> de producción en Neon (consulta de sólo lectura).
>
> Este documento es la fuente única para saber **qué está aplicado**, **qué
> falta** y **qué número sigue**. Cuando se aplique una migración, se actualiza
> aquí y se registra en `core.migracion_log`.

## 0. Operaciones de datos (no son migraciones)

| Fecha      | Script                                                     | Efecto                                                                                                                                                                                               | Reversible                                                   |
| ---------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 2026-11-28 | `scripts/_marcar_alertas_atendidas_2026-11-28.mjs --apply` | `paso_actual = 5` en las 53 alertas activas con `fecha_reporte < 2026-11-01`, para que el filtro binario Atendidas/Pendientes deje como pendiente sólo el mes en curso (89 atendidas / 1 pendiente). | Sí: `--rollback backups/alertas_paso_actual_2026-11-28.json` |
| 2026-12-28 | `scripts/division_compromisos/apply.ts --apply` | Reclasificación de **36** filas de `core.compromisos` de `clase='compromiso'` a `clase='accion_sensible'` (`cadencia_dias=21`, `madurez_probatoria='verbal'`). Distribución final: **20 `compromiso` / 36 `accion_sensible` / 0 `multisectorial`**. 3 filas anuladas excluidas e intactas. | Sí: `node --experimental-strip-types scripts/division_compromisos/apply.ts --rollback scripts/division_compromisos/respaldos/division_compromisos_2026-12-28T23-25-58-475Z.json` |

## 1. Reglas

1. Las migraciones son **aditivas**: agregan columnas con `DEFAULT`, tablas
   nuevas o índices. No borran ni renombran nada.
2. Cada archivo se aplica **una sola vez** y se anota en `core.migracion_log`
   con la clave del nombre del archivo, sin la extensión.
3. **Ninguna migración se ejecuta sin autorización explícita de la Dirección.**
   Diseñarlas y revisarlas no es ejecutarlas.
4. El número siguiente es el **mayor aplicado + 1**, sin reutilizar huecos: la
   numeración es un registro histórico, no una secuencia compacta.

## 2. Estado real (verificado en `core.migracion_log`)

### 2.1 Aplicadas

| Clave en `migracion_log`                                          | Tema                                                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `40_casos_naturaleza` … `70_sembrar_secuencia_codigos_2026_11_26` | Serie histórica (ver tabla completa abajo)                                            |
| `73_alerta_hechos_2026_11_26`                                     | Tabla `core.alerta_hechos`                                                            |
| `74_usuarios_sectoristas_lectura_2026_11_27`                      | Lectura de usuarios sectoristas                                                       |
| `75_unificar_territorio_gis_2026_11_27`                           | Unificación de territorio/GIS                                                         |
| `76_caso_priorizado_2026_11_26`                                   | `core.casos.priorizado`                                                               |
| `77_casos_actores_posicion_guia_2026_11_26`                       | `posicion` con el vocabulario de la Guía                                              |
| `78_alertas_anulacion_direccion_2026_11_27`                       | Anulación de alertas por Dirección                                                    |
| `79_alerta_hechos_fechas_2026_11_27`                              | Fechas de los hechos                                                                  |
| `80_alerta_hechos_sin_anio_2026_11_27`                            | Hechos sin año                                                                        |
| `81_mesas_como_casos_2026_11_27`                                  | Mesas como casos                                                                      |
| `82_porteo_campos_mesas_2026_11_27`                               | Satélite `core.mesa_ficha` y porteo de la ficha de mesas                              |
| `83_alerta_hechos_lineas_heredadas_2026_11_27`                    | Reinserta líneas de `hechos_recientes` que la 73 descartó                             |
| `84_indices_rendimiento_2026_11_27`                               | Índices de listados y panel de alertas                                                |
| `85_c8_hechos_fecha_compacta_2026_11_27`                          | Mueve la fecha compacta (`* 05NOV2026`) a `alerta_hechos.fecha`                       |
| `86_c8_hechos_vineta_asterisco_2026_11_27`                        | Quita la viñeta `*` inicial de los hechos                                             |
| `87_ampliar_textos_carga_historica_2026_11_27`                    | `cargo_actual` y `reuniones_dialogo.titulo` pasan a `text`                            |
| `88_auditoria_descargas_2026_11_28`                               | Tabla `audit.descargas` (auditoría de exportaciones)                                  |
| `89_mesas_nacionales_2026_11_29`                                  | Marca de mesas nacionales y `core.casos.alcance_override`                             |
| `90_trigger_mesa_nacional_2026_11_29`                             | Trigger que deriva `es_nacional` y propaga el alcance al caso                         |
| `91_ambito_mesas_nacionales_2026_11_29`                           | Ámbito de las mesas 004/005/012 y registro de la clave 54                             |
| `92_capas_mapa_2026_11_29`                                        | Capas `territorio.region`, `territorio.provincia` y `territorio.anp_reserva_nacional` |
| `94_formulario_compromisos_2026_12_18` … `110_validacion_compromisos_2026_12_23` | Serie de diciembre: formularios e hitos de compromisos, catálogos, actores priorizados, agenda por región, eventos, instituciones, herencia en cascada, espacio de diálogo y validación de compromisos (incluye `96_catalogos_compromisos` y `96_formulario_crear_cualquier_rol_2026_12_18`) |
| `111_pesca_mayorista` y `112_pesca_mayorista_mercado` | Pesca mayorista: `pesca.mayorista_mensual`, `pesca.mayorista_sincronizacion` y `pesca.mayorista_mercado_mensual` (capa del mapa y bloque del dashboard) |
| `113_extraccion_mensajes` | Extracción de mensajes WAHA/Gmail (aplicada el 28/12/2026) |
| `114_compromisos_tres_clases` | Compromisos, acciones sensibles y compromisos multisectoriales: tres clases, catálogo de 5 estados de seguimiento, cortes inmutables, propuestas, conflictos, vínculos, propuestas IA, extensiones de hitos/historial/formularios/reportes, RLS y privilegios, filtro de clase en el Anexo 14 y vista de alertas de actualización |
| `115_compromisos_extensiones` | Extensiones de gobernanza, diálogo y rendición de cuentas de compromisos: respaldo directivo/escalamientos, sesiones de mediación, devoluciones, sensemaking, percepciones, vínculo con actores, modo del formulario público y feature flags (núcleo vs. extensiones). Alinea `core.feature_flags` a la PK canónica `codigo` |
| `116_sensemaking_que_acuerdo` | Renombra `core.compromiso_sensemaking.que_acordo` → `que_acuerdo` (typo de la 115). Corrige el 42703 que hacía fallar `GET /api/v1/commitments/{id}` con 500 para todos los roles |
| `117_compromisos_ia_alta` | Extracción asistida por IA en el alta de las tres clases: tabla `core.compromiso_ia_extracciones`, columnas `core.compromisos.ia_extraccion_id` y `ia_campos_aprobados`, RLS y privilegios para `avisa_app`/`avisa_api` |
| `118_compromiso_actor_vinculo_posicion_punto_focal` | Actores vinculados del compromiso: `core.compromiso_actor_vinculo.posicion` (`a_favor`/`neutral`/`en_contra`), `es_punto_focal`, índices parciales, privilegios `avisa_app`/`avisa_api` y función `core.buscar_actores(text, integer)` para el modal |
| `119_buscar_actores_tipo_cargo_rol` | `core.buscar_actores`: `tipo` pasa a ser el valor del catálogo (`Actor público`/`Actor social`/`Actor privado`) y añade `cargo`, `rol_funcional` y `rol_actor` del actor |
| `120_reuniones_asistencia` | Reuniones: tipo de documento `lista_asistencia` (id 18), `core.reuniones_dialogo.duracion_minutos`, `core.siguiente_codigo_reunion()` (contador `REUNION-<año>` sembrado en 36) |
| `121_compromisos_tipologia_clima` | Compromisos: nueva tipología (`Articulación y gestión`, `Regulación y normativa`, `Proyectos e intervenciones`), migración de `tipo_compromiso`, catálogo actualizado y tabla `core.compromiso_clima_reportes` con RLS y privilegios |

Claves históricas fuera de la serie numérica, también aplicadas:
`casos_tematica_anulable`, `distritos_inei_2025` y
`54_demandas_desvinculo_caso_2026_11_24`.

> **La `54` se registró el 29/11/2026 sin volver a ejecutarla.** Su efecto ya
> estaba en los datos (CS-2026-0003 sin demandas vinculadas), pero la clave
> faltaba en el log. Se insertó de forma idempotente para que el registro
> refleje la realidad y nadie la repita por error.

### 2.2 Pendientes de aplicar

No hay migraciones pendientes de aplicar.

> **Compromisos de tres clases (28/12/2026).** La
> `114_compromisos_tres_clases` se aplicó en Neon. Verificado: catálogo de 5
> estados (`sin_informacion`, `en_proceso`, `incumplido`, `cumplido`,
> `desestimado`), los 56 compromisos existentes quedaron con `clase='compromiso'`
> y `es_legado=true` (18 `cumplido`, 19 `incumplido`, 18 `sin_informacion`, 1
> `desestimado`), las cinco tablas nuevas
> (`compromiso_actualizaciones`, `compromiso_propuestas`,
> `compromiso_conflictos`, `compromiso_vinculos`, `compromiso_ia_propuestas`),
> las vistas `analytics.vw_anexo_14_seguimiento_compromisos` y
> `analytics.vw_compromisos_alertas_actualizacion`, y los privilegios de
> `avisa_api`.
>
> **Numeración.** La `113_extraccion_mensajes` (extracción de mensajes
> WAHA/Gmail) se aplicó en Neon el 28/12/2026 (`2026-12-28T20:07:54.184Z`), con
> posterioridad a la `114` (`2026-12-28T19:27:15.870Z`). El trabajo de
> compromisos de tres clases usó el número **114** y no tocó el archivo 113.
> Con la `115` ya aplicada, el siguiente número libre es **116**.
>
> **Fix de sensemaking (28/12/2026).** La `116_sensemaking_que_acuerdo` se
> aplicó en Neon (`2026-12-28T22:52:59.446Z`). La 115 creó la columna como
> `que_acordo` (sin la «u») mientras el repositorio, la API y la SPA usan
> `que_acuerdo`; el detalle del compromiso fallaba con 42703 y devolvía 500.
> La 116 renombra la columna de forma condicional e idempotente (la tabla estaba
> vacía) y la 115 quedó corregida para bases nuevas. Verificado: el detalle
> responde OK para sectorista, dirección, alta dirección y administrador.
> **Siguiente número libre: 119.**
>
> **Extracción IA en el alta (28/12/2026).** La `117_compromisos_ia_alta` se
> aplicó en Neon (`2026-12-28T23:39:55.944Z`) y se re-ejecutó para verificar
> idempotencia. Verificado: tabla `core.compromiso_ia_extracciones` con RLS
> forzada, columnas `core.compromisos.ia_extraccion_id` (uuid) y
> `ia_campos_aprobados` (jsonb), y clave `117_compromisos_ia_alta` en
> `core.migracion_log`.
>
> **Actores vinculados del compromiso (29/12/2026).** La
> `118_compromiso_actor_vinculo_posicion_punto_focal` se aplicó en Neon
> (`2026-12-29T22:46:50.189Z`) y se re-ejecutó para verificar idempotencia.
> Verificado: columnas `posicion` (`varchar(20) not null default 'neutral'`,
> CHECK `a_favor`/`neutral`/`en_contra`) y `es_punto_focal` (`boolean not null
> default false`), índices parciales `ix_compromiso_actor_vinculo_posicion` e
> `ix_compromiso_actor_vinculo_punto_focal`, RLS forzada heredada de la 115,
> privilegios `SELECT/INSERT/UPDATE` para `avisa_app` y `avisa_api`, y función
> `core.buscar_actores(text, integer)` con `EXECUTE` para ambos roles. Prueba
> real de la función: «pescadores», «OSPA», «GORE Arequipa» y una organización
> devuelven filas con `tipo` derivado (Actor / OSPA / Institución / Sociedad
> civil / Empresa) y `tipo_actor` crudo del catálogo. Alta/edición de un
> vínculo probada en transacción revertida (incluido CHECK inválido → 23514).
> **Siguiente número libre: 119.**
>
> **Tipo de actor y cargo/rol (29/12/2026).** La
> `119_buscar_actores_tipo_cargo_rol` se aplicó en Neon
> (`2026-12-29T23:27:51.824Z`). `core.cat_tipos_actor` sólo admite tres valores
> (`Actor público`, `Actor social`, `Actor privado`), así que `buscar_actores`
> devuelve `tipo` = `tipo_actor` (sin etiquetas derivadas) y añade `cargo`
> (`core.actores.cargo_actual`), `rol_funcional` y `rol_actor`. La función se
> recreó (cambia la firma de salida) y se re-otorgó `EXECUTE` a `avisa_app` y
> `avisa_api`. **Siguiente número libre: 121.**
>
> **Reuniones y lista de asistencia (29/12/2026).** La
> `120_reuniones_asistencia` se aplicó en Neon
> (`2026-12-29T23:37:30.883Z`). Crea `core.cat_tipos_documento`
> `lista_asistencia` (id 18), añade `core.reuniones_dialogo.duracion_minutos`
> (check `> 0`) y `core.siguiente_codigo_reunion()` con contador
> `REUNION-2026` sembrado en 36 (siguiente `RD-2026-037`). **Siguiente número
> libre: 122.**
>
> **Tipología de compromisos y reportes de clima social (30/12/2026).** La
> `121_compromisos_tipologia_clima` se aplicó en Neon
> (`2026-12-30T05:49:56.415Z`) y se re-ejecutó para verificar idempotencia.
> Reemplaza la tipología histórica (`Actividad`/`PIP`) por `Articulación y
> gestión`, `Regulación y normativa` y `Proyectos e intervenciones`: amplía
> `core.compromisos.tipo_compromiso` y `core.cat_tipos_compromiso.codigo` a
> `varchar(80)`, migra los 56 compromisos existentes a `Articulación y gestión`
> (los `PIP`, si los hubiera, a `Proyectos e intervenciones`), conserva los ids
> 1 y 2 del catálogo y añade `Regulación y normativa` (id 3). Crea
> `core.compromiso_clima_reportes` con índice único parcial
> `(compromiso_id, documento_id)` activo, RLS forzada y privilegios
> `SELECT/INSERT/UPDATE` para `avisa_app` y `avisa_api`. **Siguiente número
> libre: 122.**
>
> **Extensiones de compromisos (28/12/2026).** La
> `115_compromisos_extensiones` se aplicó en Neon
> (`2026-12-28T22:12:49.957Z`). Verificado: 14 columnas de extensión en
> `core.compromisos`, las 9 tablas nuevas (escalamientos, sesiones de mediación
> y sus hijas, devoluciones, sensemaking, percepciones, vínculo con actores),
> `core.compromiso_formularios.modo` y `core.feature_flags` con 26 filas (9
> preexistentes intactas con `activo=false` + 17 nuevas con `activo=true`).
> **Alineación de `feature_flags`:** la tabla canónica de Neon usa la PK
> `codigo` (no `clave`); la 115 se corrigió para crear/alterar sobre `codigo`,
> con ALTERs aditivos idempotentes y un bloque DO que renombra `clave`→`codigo`
> en bases creadas con el borrador anterior. El contrato TS
> (`lib/db/repos/feature-flags.ts`) sigue exponiendo `clave` mediante el alias
> `codigo as clave`; Angular no cambia.
>
> **Pesca mayorista (27/12/2026).** Las `111_pesca_mayorista` y
> `112_pesca_mayorista_mercado` se aplicaron en Neon y se hizo la carga inicial
> con `npm run pesca:sync`: 804 436 filas leídas, 55 052 grupos mensuales,
> 55 090 grupos por mercado, 96 meses (2019-01 … 2026-12), datos al
> 2026-12-24. Las consultas de `/api/v1/pesca/mayorista` y
> `/api/v1/pesca/dashboard` respondieron correctamente contra Neon.

La `92_capas_mapa_2026_11_29` se aplicó el 29/11/2026 y **no introduce datos**: crea
`territorio.region` (25 filas, unión de los distritos por prefijo de ubigeo con
`ST_MakeValid` + `ST_SimplifyPreserveTopology`), `territorio.provincia` (196) y la
tabla vacía `territorio.anp_reserva_nacional`. Las 42 Reservas Nacionales se
cargaron aparte con `scripts/_cargar_anp_reserva_nacional.mjs --apply` desde
`gis/derived/anp_reserva_nacional.geojson` (48 features disueltas por `codigo`).
Verificado: 25 regiones, 196 provincias, 42 ANP válidas (MultiPolygon), todas
`categoria = 'Reserva Nacional'`.

> **Priorización de la demo (datos, no migración).** El 29/11/2026 se marcaron
> como `priorizado = true` los cuatro casos abiertos más recientes para que la
> tabla «Casos priorizados» del panorama no salga vacía: `CS-2026-0003`,
> `CS-2026-0015`, `CS-2026-0010` y `CS-2026-0014`. Lo hace
> `scripts/_priorizar_ultimos_casos_2026-11-29.mjs` (simulación por defecto,
> `--apply` escribe). Es reversible con un `update ... set priorizado = false`.

La `88` (auditoría de descargas) se llevó a producción el 28/11/2026 y la
`90`/`91` el 29/11/2026.

La `82_porteo_campos_mesas` se aplicó el 27/11/2026 en una única transacción
con `COMMIT`: creó `core.mesa_ficha` (satélite 1:1 del caso espejo) y portó la
ficha de las 21 mesas. Verificado tras el `COMMIT`: 21 fichas alineadas a los
casos `MD-2026-0001..0021`, 0 mesas sin ficha, 0 desalineadas y la clave
`82_porteo_campos_mesas_2026_11_27` en `core.migracion_log`.

> **La regla «más de tres regiones ⇒ Nacional» es ahora un trigger.** La `89`
> marcó las mesas nacionales con un `update` puntual; la `90` añade
> `core.mesa_es_nacional(text)`, el trigger BEFORE que recalcula
> `es_nacional` en cada escritura y el trigger AFTER que fija o limpia
> `core.casos.alcance_override` del caso espejo. La marca es un valor
> **derivado**: una edición manual de `es_nacional` se sobrescribe. Verificado
> con una transacción revertida (`OAIPCS-013` → `ambito = 'Loreto'` desmarca la
> mesa y limpia el override; el `rollback` lo restaura).
>
> La `91` completó las tres mesas que la `89` dejó sin clasificar:
>
> | Mesa         | Ámbito escrito                                   | Fundamento                                                                                                                                            |
> | ------------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
> | `OAIPCS-004` | `Nacional`                                       | Comisión Sectorial de Transferencia MYPE e Industria (RM N° 159-2017-PRODUCE): transferencia de competencias a los gobiernos regionales, todo el país |
> | `OAIPCS-005` | `Nacional`                                       | Grupo de Trabajo Multisectorial de la Política Nacional Multisectorial de Descentralización (RM N° 120-2022-PCM)                                      |
> | `OAIPCS-012` | `Apurímac, Ayacucho, Cusco, Junín, Huancavelica` | VRAEM Productivo (DS N° 006-2023-PCM): el valle abarca cinco departamentos                                                                            |
>
> Resultado: **nueve** mesas nacionales (001, 002, 003, 004, 005, 012, 013,
> 015 y 034), todas con su caso espejo en alcance 5, y cero discrepancias entre
> la marca almacenada y la regla.

> **El número `89` quedó para las mesas nacionales.** La búsqueda de alertas
> por nombre de sectorista necesitaba resolver `core.usuarios.nombre` para roles
> distintos de `administrador` (la política `p18_usuarios_sel` sólo deja ver la
> fila propia). Se resolvió con `core.nombres_sectoristas()` de la **74**, que ya
> está aplicada y es `security definer`: `listAlerts` la usa como `left join` y
> como columna de búsqueda, con el join original a `core.usuarios` como respaldo.
> No hizo falta DDL por ese motivo, así que el `89` se usó para la marca de mesas
> nacionales (`migration/89_mesas_nacionales_2026_11_29.sql`): añade
> `core.mesas_dialogo.es_nacional` y `core.casos.alcance_override`, y ajusta
> `core.alcance_caso()` para respetar el override.

### 2.3 Diseñadas, no aplicadas

Las propuestas del Bloque C (riesgo concreto, tipologías de actor, artes de
pesca, datos de organización, locales, motivo de descarte en el alta de alertas)
siguen **sin decisión funcional**, así que no se numeran todavía.

## 3. Claves huérfanas del plan

El plan original hablaba de `71_proceso_instancia_cascada` y
`72_cronologia_vinculos_cascada`. **No existen en `migracion_log`** y no hace
falta crearlas: la `66_fk_borrado_cascada_2026_11_26` absorbió su contenido.
Si alguna herramienta busca esas claves, debe leer la 66.

## 4. Correspondencia con el plan de cambios

La numeración del plan (Anexo A) quedó desfasada al ejecutarse los cambios:

| Plan                                        | Migración real                               | Estado                          |
| ------------------------------------------- | -------------------------------------------- | ------------------------------- |
| 71 — `core.casos.priorizado`                | `76_caso_priorizado_2026_11_26`              | Aplicada                        |
| 72 — CHECK de `core.casos_actores.posicion` | `77_casos_actores_posicion_guia_2026_11_26`  | Aplicada                        |
| 73 — `core.alerta_hechos`                   | `73_alerta_hechos_2026_11_26` (+ 79, 80, 83) | Aplicada; 83 pendiente          |
| 74+ — Bloque C                              | Sin asignar                                  | Pendiente de decisión funcional |

## 5. Decisiones de fechas ratificadas

### 5.1 `valid_to` es un fin **exclusivo**

Una membresía se cierra con `valid_to = current_date` y la nueva arranca con
`valid_from = current_date`. Por eso todos los predicados de vigencia usan
`valid_to > current_date` (estrictamente mayor) y `valid_from <= current_date`.

Predicados verificados en el código:

| Archivo                                                                                                                          | Uso                       |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `lib/db/repos/actors.ts` (`ACTOR_FROM`, `membresiaVigenteDe`, `cerrarMembresiaVigente`, `listActors`, `listMembresiasDeActores`) | Membresías del directorio |
| `lib/db/repos/cases.ts` (`getCaseByCode`, organización ancla del actor)                                                          | Ficha del caso            |

El mismo criterio rige en `core.actor_membresia`, `config.parametro`,
`domain.artefacto` y `kag`. **No cambiar a `>=`**: duplicaría la vigencia el día
del reemplazo.

### 5.2 Zona horaria

- Backend: los instantes se emiten en UTC (ISO-8601) y las fechas de negocio
  con `to_char(..., 'YYYY-MM-DD')`. Donde importa el instante local se usa
  `at time zone 'America/Lima'` (p. ej. `fecha_ultima_actualizacion`).
- Frontend: `core/fecha/zona-horaria.ts` es el único traductor. `hoyIso()` y
  `diaIso(fecha)` devuelven el día de Lima; **no usar
  `new Date().toISOString().slice(0, 10)`**, que desde las 19:00 devuelve el
  día siguiente.
- `shared/formato-fecha.ts` es el formato único de lectura (`02NOV2025`) y
  `formatearFechaHora` ya compone la hora con `partesEnZona` (zona de Lima), no
  con la hora local del navegador.

## 6. Cómo aplicar una migración (procedimiento)

```sh
# 1. Respaldo lógico del esquema afectado (fuera de este repositorio).
# 2. Aplicar con la URL de propietario, en orden y con ON_ERROR_STOP.
psql "$NEON_OWNER_URL" -v ON_ERROR_STOP=1 -f migration/84_indices_rendimiento_2026_11_27.sql

# 3. Registrar la clave en core.migracion_log (la hace el runner del proyecto;
#    si se aplica a mano, insertarla con la misma convención).
```

Después de aplicar: actualizar este documento y volver a correr el _contract
check_ (los `SELECT` principales de los listados) para detectar `42703`.

## 7. Operaciones de datos aplicadas el 2026-11-28

| Fecha      | Script                                                            | Filas afectadas                                                                                                                                             | Cómo revertir                                                                                                                      |
| ---------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-28 | `scripts/_b5_anclas_membresias_2026-11-28.mjs --apply`            | `core.actores.organizacion_ancla_uid`: 292 personas. `core.actores.caso_ancla_id`: 45 actores. `core.actor_membresia.cargo`: 249 membresías. `valid_to`: 0. | `node scripts/_b5_anclas_membresias_2026-11-28.mjs --rollback` (lee `backups/b5_anclas_membresias_2026-11-28T10-00-12-397Z.json`). |
| 2026-11-28 | `scripts/_b7_restaurar_ruc_2026-11-28.mjs --apply`                | 0 filas.                                                                                                                                                    | No aplica: no se escribió nada.                                                                                                    |
| 2026-11-28 | `scripts/_derivar_region_actores_2026-11-28.mjs --apply`          | `core.actores.region_id`: +63 actores. Sólo filas con `region_id is null`.                                                                                  | `node scripts/_derivar_region_actores_2026-11-28.mjs --rollback` (lee `backups/b1_region_actores_2026-11-28.json`).                |
| 2026-11-28 | `scripts/b3_cargar_dvpa.py --apply`                               | 186 actores nuevos, 2 membresías, 186 nodos KAG. Sin PII.                                                                                                   | `--rollback` (lee `backups/dvpa_2026-11-28.json`); probado en una ejecución.                                                       |
| 2026-11-28 | `scripts/b3_cargar_dvpa.py --rollback --apply`                    | Borra los 186 actores del DVPA, 2 membresías y 186 nodos KAG (COMMIT).                                                                                      | Volver a cargar con `--apply`. El set de 186 ya no está en `backups/dvpa_2026-11-28.json` (se sobrescribió con el de 164).         |
| 2026-11-28 | `scripts/b3_cargar_dvpa.py --apply --excluir-casi-duplicados`     | **164 actores** (excluye 22 casi-duplicados), 1 membresía, 164 nodos KAG.                                                                                   | `--rollback` (lee el respaldo de esa ejecución).                                                                                   |
| 2026-11-28 | `scripts/b2_proponer_casos_actores.py --apply`                    | **175 vínculos** en `core.casos_actores` (176 propuestos, 1 ya existía). `posicion='Neutral'`, `nivel_influencia=50`.                                       | Respaldo `backups/b2_casos_actores_2026-11-28.json`; borrar por `id` las filas del respaldo.                                       |
| 2026-11-28 | `scripts/_sembrar_reuniones_participantes_2026-11-28.mjs --apply` | 2 reuniones futuras (`RD-2026-035`, `RD-2026-036`) y 15 participantes en 5 reuniones.                                                                       | `--rollback` (lee `backups/_respaldo_reuniones_participantes_2026-11-28.json`).                                                    |
| 2026-11-28 | `scripts/_marcar_alertas_atendidas_2026-11-28.mjs --apply`        | 53 alertas con `fecha_reporte < 2026-11-01` a `paso_actual = 5`.                                                                                            | `--rollback` (lee `backups/alertas_paso_actual_2026-11-28.json`).                                                                  |

- **B5:** la organización ancla sale de la membresía vigente más reciente de cada
  persona; el caso ancla, del caso con más vínculos vigentes (empate: el más
  reciente por `fecha_inicio`); el cargo, de `core.actores.cargo_actual` con
  respaldo en `legacy.dim_actores.c06`. `valid_to` no se tocó: ni el legado ni
  ninguna otra tabla traen fecha de cese.
- **B7:** el RUC del legado es `legacy.dim_organizacion.c14` (5 filas) y ya
  estaba completo. Las 22 filas de `c07` son inscripciones SUNARP, ya cargadas
  en `core.organizaciones.inscripcion_sunarp`; no son RUC y cargarlas como tal
  habría corrompido el dato.
- **OSPA:** `expediente_ospa` y `estado_ospa` siguen vacíos por falta de fuente;
  ver `docs/06_operacion/OSPA-sin-fuente-2026-11-28.md`.
- **Región de actores:** los cuatro pasos (legado, membresía, caso ancla, matriz)
  sólo rellenan `region_id is null`, nunca sobrescriben. El legado «Más de Uno» se
  salta; las regiones multi-región o ambiguas no se adivinan. Los pasos de caso y
  matriz se limitan a `tipo_actor_id = 2` porque sólo el Actor social hereda
  territorio; un Actor público o privado no se marca por el lugar de un caso.
- **Reuniones sembradas:** `core.reuniones_dialogo` no tiene columna de estado.
  «Iniciada» se representa con `fecha = now()` y `programada = false`; ese es el
  criterio que usa la vista.
- **DVPA:** se ejecutó el _rollback_ de la carga de 186 y se recargó con
  `--excluir-casi-duplicados`, dejando **164**. El orden importa: B3 se ejecutó
  antes que B2 para que los vínculos apunten a actores que sobreviven al
  _rollback_. De las 22 excluidas, 19 tienen candidato único de fusión, 3 son
  ambiguas (Edgar Jiménez, Edwin Villajuan, Carlos Quispe) y 1 es una persona
  nueva (DAIME) que aparece dos veces en el Excel.
- **B2:** de los 176 pares derivables, 35 no tienen match porque el nombre es
  institucional (GORE, OSPA…); se aplicó **sin** `--con-institucion`, así que esos
  quedan fuera. `posicion='Neutral'` es legado admitido por
  `casos_actores_posicion_guia_check`.
- **Estado final verificado:** 1572 actores, 597 con región, 238 vínculos
  `casos_actores`, 31 casos, 150 actores vinculados.

## 8. Operaciones de datos aplicadas el 2026-12-28

| Fecha      | Script                                              | Filas afectadas | Cómo revertir |
| ---------- | --------------------------------------------------- | --------------- | ------------- |
| 2026-12-28 | `scripts/division_compromisos/apply.ts --apply`     | **36** filas de `core.compromisos`: `clase` `compromiso → accion_sensible`, `cadencia_dias=21`, `madurez_probatoria='verbal'`. Quedan 20 `compromiso` / 36 `accion_sensible` / 0 `multisectorial`. 3 anuladas excluidas. | `node --experimental-strip-types scripts/division_compromisos/apply.ts --rollback scripts/division_compromisos/respaldos/division_compromisos_2026-12-28T23-25-58-475Z.json` |

- **Respaldo:** `scripts/division_compromisos/respaldos/division_compromisos_2026-12-28T23-25-58-475Z.json`
  (36 filas completas de `core.compromisos` + datos asociados + manifiesto).
- **Auditoría:** 36 filas nuevas en `audit.cambios` (`tabla='core.compromisos'`,
  `accion='UPDATE'`, `rol_codigo='administrador'`).
- **Metadatos preservados:** `es_legado=true`, `version=1`,
  `fecha_ultima_actualizacion` y `updated_at` sin cambios en las 36 filas.
- **Datos asociados:** sin cambios (118 hitos, 118 historial, 18 demandas,
  9 formularios; el resto 0).
- **Filas anuladas:** `CS-2025-0011_COMP001/002/003` excluidas del lote e
  intactas (siguen `compromiso`, `cadencia_dias` NULL, `es_legado=true`,
  `version=1`).
- **Verificación:** 0 violaciones de CHECK; `listCommitments` con GUC de
  administrador devuelve `compromiso=20`, `accion_sensible=36`,
  `multisectorial=0`, `all=56`; rollback simulado revirtió 36/36 y volvió a
  56 `compromiso` dentro de la transacción.
- **Diseño y detalle:** `docs/06_operacion/HERRAMIENTA_DIVISION_COMPROMISOS.md`.
