# Compromisos, acciones sensibles y compromisos multisectoriales

**Diseño e implementación · migración 114**

| Campo | Valor |
| --- | --- |
| Fecha | 2026-12-28 |
| Estado | Implementado y migrado en Neon (migración 114 aplicada el 28/12/2026). |
| Alcance | `core.compromisos`, `core.hitos_compromiso`, `core.compromiso_formularios`, `core.compromiso_avance_reportes`, API Next (`app/api/v1/**`, `lib/db/**`) y SPA Angular (`angular/src/app/**`). |
| Migración | **114_compromisos_tres_clases** aplicada en Neon el 28/12/2026. La última aplicada antes era `112_pesca_mayorista_mercado`. `migration/113_extraccion_mensajes.sql` es un archivo no relacionado, sin seguimiento y no aplicado; por eso esta migración usa **114**. Siguiente número libre: **115**. |
| Regla de evidencia | Lo verificado en la base viva y en el código se cita con su nombre real. Lo que es propuesta se marca como tal. |

---

## 0 · Resumen ejecutivo

La operación de seguimiento de la OAIPCS atiende tres objetos distintos que hoy viven
mezclados en `core.compromisos`:

1. **Compromisos**: acuerdos formales (relatoría, acta, oficio) que buscan evitar el
   costo político de Alta Dirección. Se actualizan con baja frecuencia (1 a 10 meses) y
   exigen fuente verificable.
2. **Acciones sensibles**: responsabilidades concretas de áreas que la OAIPCS empuja
   para desbloquear. Se actualizan con alta frecuencia (alerta a los 21 días), pueden
   no tener relatoría y necesitan distinguir gestión verbal de hechos respaldados.
3. **Compromisos multisectoriales**: compromisos originados en espacios de diálogo
   (`core.mesas_dialogo`) que se actualizan mediante un enlace enviado a varias áreas.
   Las áreas proponen; la OAIPCS consolida. El conflicto entre versiones es normal y
   debe hacerse visible.

### Decisiones de diseño

| # | Decisión | Motivo |
| --- | --- | --- |
| D1 | **Discriminador `clase` en `core.compromisos`**, no tres tablas separadas. | Conserva las 56 filas, los 118 hitos, los 8 formularios, las FKs, la RLS, la secuencia de códigos y la vista del Anexo 14. Evita duplicar `hitos_compromiso`, `compromiso_formularios` y `compromiso_avance_reportes`. |
| D2 | **Catálogo nuevo `core.cat_estados_seguimiento`** (5 estados) y columna `estado_seguimiento_id`; `estado_id` y `cat_estados_compromiso` se conservan como espejo legado. | No rompe `listCommitments`, `estadisticas`, `validacion`, `analytics.vw_anexo_14` ni la SPA actual. Un trigger mantiene ambos estados sincronizados. |
| D3 | **`caso_id` pasa a nullable** con `CHECK (clase <> 'compromiso' OR caso_id IS NOT NULL)`. | Las acciones sensibles y los multisectoriales pueden no colgar de un caso. Los 53 activos actuales tienen caso y no cambian. |
| D4 | **`accion_compromiso` es inmutable** (acuerdo literal original). Se añaden `titulo`, `descripcion_inicial` y `descripcion_actual`. | La IA y el formulario nunca sobrescriben el texto original; el diff compara `descripcion_actual` contra la propuesta. |
| D5 | **`compromiso_actualizaciones` es inmutable** (solo `SELECT`/`INSERT`). Cada cambio efectivo crea un corte con `version` y `hash_contenido`. | Trazabilidad y idempotencia sin ruido de historial. |
| D6 | **Las propuestas externas no escriben el canónico**: van a `compromiso_propuestas` con `area_id`, `corte_id`, `diff` y `estado`. La consolidación es un acto explícito de OAIPCS. | Evita carreras y pérdida de versiones; hace visible el conflicto. |
| D7 | **La IA nunca escribe**: propone en `compromiso_ia_propuestas` con citas y política de fuente; el humano aprueba y el endpoint canónico aplica. | Cumple «diff view, no direct write» y deja auditoría. |
| D8 | **Núcleo interoperable separado de extensiones internas**: el modelo de tres clases, estados, cortes, vínculos, clima y madurez es núcleo; el chat IA, los enlaces externos, las alertas de 21 días y las vistas operativas son extensión interna. | Permite entregar a OGTI sin bloquear por la iteración de flujos internos. |

---

## 1 · Ontología y modelo de clases

### 1.1 Las tres clases

| Dimensión | Compromiso | Acción sensible | Compromiso multisectorial |
| --- | --- | --- | --- |
| Objetivo | Evitar costo político de Alta Dirección (preguntas congresales, fricción política) por demandas ciudadanas de incumplimiento; promesas orales o «apagafuegos». | Acelerar la atención de responsabilidades concretas de áreas, presionando y emitiendo requerimientos de información desde OAIPCS (y a veces a Alta Dirección) para desbloquear acciones cuyos dueños no son Alta Dirección. | Compromisos originados en espacios de diálogo que involucran a varias áreas y se actualizan por enlace. |
| Origen típico | Caso, reunión, relatoría, acta, oficio. | Responsabilidad interna de un área; puede derivar de un compromiso o de un espacio. | `core.mesas_dialogo` (espacio de diálogo) y su caso espejo. |
| Documento formal | Siempre hay relatoría u otro documento formal. | No siempre hay relatoría ni documento formal. | Puede haber acta/relatoría del espacio; las áreas no siempre tienen hitos. |
| Cadencia | 1 a 10 meses (`cadencia_meses`). | Hasta 21 días (`cadencia_dias`, alerta visual a los 21 días). | 1 a 10 meses (`cadencia_meses`). |
| Fuente | Obligatoria en todo estado sustantivo. | Puede haber muchas fuentes o ninguna; se marca `madurez_probatoria`. | Obligatoria en estado sustantivo; las propuestas externas pueden llegar sin fuente y se marcan. |
| Hitos | Existentes; se conservan. | Núcleo de la vista: gestión de hitos y trazabilidad completa de estados. | Opcionales; la UI se basa en texto y texto largo con información previa como referencia. |
| Actualización | Página mínima: título, descripción inicial, estado de 5 valores, fuente, cadencia, clima. | Pantalla compleja: hitos, historial, madurez probatoria, clima, vínculos. | Enlace externo por área; propuestas, diff, conflictos y consolidación OAIPCS. |
| Vista shell | `/compromisos` | `/acciones-sensibles` | `/compromisos-multisectoriales` |

### 1.2 Decisión: discriminador `clase` vs. tablas separadas

**Recomendación: discriminador `clase` en `core.compromisos`.**

| Criterio | `clase` en `core.compromisos` | Tres tablas separadas |
| --- | --- | --- |
| Datos existentes | 56 filas, 53 activas, 118 hitos, 8 formularios: se conservan con `clase='compromiso'`. | Requiere migrar y duplicar relaciones; riesgo de perder FKs y RLS. |
| Relaciones | `hitos_compromiso`, `compromiso_formularios`, `compromiso_avance_reportes`, `compromiso_distritos`, `compromiso_colaboradores`, `compromiso_pip`, `compromiso_evento` siguen apuntando a `core.compromisos.id`. | Cada tabla hija necesitaría FK polimórfica o tres tablas hijas. |
| Código y API | `GET/PATCH /v1/commitments` sigue funcionando; se añade `clase` como filtro. | Habría que duplicar endpoints, mapeos y permisos. |
| RLS | Una sola política de clasificación y herencia para todas las clases. | Tres juegos de políticas y riesgo de divergencia. |
| Campos específicos | Columnas anulables con `CHECK` condicionado por `clase`; pocas y estables. | Tablas 1:1 (`accion_sensible`, `multisectorial`) como `compromiso_pip`; más joins. |
| Consultas transversales | Listados, tablero político, vínculos y búsqueda global consultan una tabla. | Uniones o vistas para cada lectura transversal. |

**Consecuencia**: `core.compromisos` sigue siendo el supertipo. Las columnas específicas
de cada clase son anulables y se validan con `CHECK` condicionados por `clase` y con
validación de aplicación. No se crean tablas 1:1 salvo que en el futuro una clase
acumule más de ~8 columnas propias; hoy no es el caso.

### 1.3 Campos compartidos y específicos

**Compartidos por las tres clases**

- Identidad y código: `id`, `codigo_compromiso`, `clase`, `titulo`.
- Texto: `accion_compromiso` (literal original, inmutable), `descripcion_inicial`,
  `descripcion_actual`.
- Estado: `estado_id` (legado), `estado_seguimiento_id` (nuevo, 5 estados).
- Fuente: `fuente_tipo`, `fuente_actualizacion`, `documento_fuente_id`.
- Actualización: `fecha_ultima_actualizacion`, `version`, `es_legado`.
- Contexto: `unidad_responsable_id`, `caso_id` (nullable), `mesa_id` (nullable),
  `alcance_id`, `tematica_id`, `nivel_gobierno`, `priorizado`, `priorizado_origen`.
- Clima: `clima_social`, `clima_social_nota`.
- Auditoría estándar: `created_at/by`, `updated_at/by`, `origen_dato`, `confidence`,
  `es_validado_humano`, `nivel_clasificacion`, `anulado_*`.
- Validación existente: `validacion_estado`, `validacion_limite`,
  `validacion_respondida_en`, `validacion_resultado`, `validacion_observacion`,
  `validacion_usuario_id`.

**Específicos de compromiso**

- `cadencia_meses` (1–10).
- `tipo_compromiso` (`Actividad`/`PIP`), `redefinido_de_id`, `criterios_smart`,
  `evidencia_cumplimiento_uri`, `atiende_brecha_genero`, `formal_verbal`,
  `clasificacion_alcance`, `asumido_ministro`, `demanda_id`, `punto_focal_*`.
- `caso_id` obligatorio.

**Específicos de acción sensible**

- `cadencia_dias` (1–21; por defecto 21).
- `madurez_probatoria` (`verbal`, `borrador`, `con_evidencia`) a nivel de registro y de
  hito.
- `caso_id` y `mesa_id` opcionales.
- Hitos con historial de estados y madurez probatoria.

**Específicos de compromiso multisectorial**

- `mesa_id` obligatorio (origen en `core.mesas_dialogo`).
- `cadencia_meses` (1–10).
- Propuestas externas, cortes, diff y conflictos.
- `caso_id` opcional (se puede heredar de `mesas_dialogo.caso_id` al crear).

### 1.4 `caso_id` nullable y datos existentes

**Estado verificado en la base viva (2026-12-28)**

- `core.compromisos`: 56 filas, 53 activas (`anulado_en is null`), 0 con `caso_id` nulo.
- Distribución activa: 18 `Cumplido`, 19 `Vigente_Vencido`, 15 `Vigente_Pendiente`,
  1 `Desestimado`.
- `core.hitos_compromiso`: 118 filas.
- `core.hitos_compromiso_estado_historico`: 0 filas.
- `core.compromiso_formularios`: 8 filas; `core.compromiso_avance_reportes`: 0 filas.
- `core.mesas_dialogo`: 21 filas; `core.cat_unidades_organicas`: 86 filas.
- `core.compromisos.caso_id` es `NOT NULL` con FK `ON DELETE CASCADE`.

**Cambio propuesto**

1. `ALTER TABLE core.compromisos ALTER COLUMN caso_id DROP NOT NULL`.
2. `CHECK (clase <> 'compromiso' OR caso_id IS NOT NULL)`.
3. `CHECK (clase <> 'multisectorial' OR mesa_id IS NOT NULL)`.
4. `CHECK (clase <> 'accion_sensible' OR cadencia_dias BETWEEN 1 AND 21)`.
5. `CHECK (clase <> 'compromiso' OR cadencia_meses BETWEEN 1 AND 10)`.

**Impacto controlado**

- `COMMITMENT_FROM` ya usa `left join core.casos c on c.id = cmp.caso_id`; el listado y
  el detalle toleran `caso_id` nulo (`caso: null`).
- `analytics.vw_anexo_14_seguimiento_compromisos` usa `JOIN core.casos`; las filas sin
  caso quedan fuera, que es lo correcto para el Anexo 14. Se añade
  `WHERE c.clase = 'compromiso'` para que acciones sensibles o multisectoriales con
  caso no se cuelen en la matriz de compromisos.
- `core.propagar_priorizado_caso()` actualiza por `caso_id`; las filas con `caso_id`
  nulo simplemente no se ven afectadas.
- `createCommitment` seguirá exigiendo caso para `clase='compromiso'`; para las otras
  clases el caso es opcional.
- `core.compromisos` RLS no depende de `caso_id`.

**Mapeo de las 53 filas activas**

| Estado legado | Filas | `clase` | `estado_seguimiento` | `es_legado` | Nota |
| --- | ---: | --- | --- | --- | --- |
| `Cumplido` | 18 | `compromiso` | `cumplido` | `true` | Estado terminal; sin fuente histórica. |
| `Desestimado` | 1 | `compromiso` | `desestimado` | `true` | Estado terminal; sin fuente histórica. |
| `Vigente_Vencido` | 19 | `compromiso` | `incumplido` | `true` | Estado sustantivo; se marca legado sin fuente. |
| `Vigente_Pendiente` | 15 | `compromiso` | `sin_informacion` | `true` | Estado inicial/sin corte; es el más honesto. |

Las 3 filas anuladas también reciben `clase='compromiso'`, `es_legado=true` y su mapeo
de estado; la papelera sigue funcionando.

### 1.5 Vistas de shell y mapeo a clases

| Vista shell | Ruta | Clase | Filtro API | Nota |
| --- | --- | --- | --- | --- |
| Compromisos | `/compromisos` | `compromiso` | `clase=compromiso` | Vista existente; se añade tablero político y actualización mínima. |
| Acciones sensibles | `/acciones-sensibles` | `accion_sensible` | `clase=accion_sensible` | Vista nueva; inbox, hitos, historial, madurez, alerta 21 días. |
| Compromisos multisectoriales | `/compromisos-multisectoriales` | `multisectorial` | `clase=multisectorial` | Vista nueva; mesas, propuestas, diff, conflictos, enlaces. |
| Validación de compromisos | `/compromisos/validacion` | `compromiso` | `clase=compromiso` | Se conserva la ruta y el flujo de 24 h. |

`GET /api/v1/commitments` sin `clase` mantiene el comportamiento actual:
`clase=compromiso`. Las vistas nuevas envían `clase` explícita. Para el tablero
político se admite `clase=all` (solo roles internos con permiso de lectura).

### 1.6 Vínculos suaves

`core.compromiso_vinculos` refleja relaciones explícitas sin cascadas de negocio ni
relación 1:1 obligatoria con casos de conflicto:

- `deriva_de`: el origen deriva del destino. Ejemplo: una acción sensible
  (`origen_id`) deriva de un compromiso oral o de un compromiso multisectorial
  (`destino_id`).
- `vinculado_a`: relación simétrica de contexto. Se guarda una sola fila; la API la
  devuelve en ambos sentidos con `direccion: 'saliente' | 'entrante'`.

Reglas:

- `origen_id <> destino_id`.
- Único parcial por `(origen_id, destino_id, tipo)` con `anulado_en IS NULL`.
- Baja lógica con `anulado_en`, `anulado_por`, `motivo_anulacion`.
- No se borran compromisos en cascada por tener vínculos; si se anula un compromiso,
  el vínculo sigue visible con el estado del otro extremo.
- Permiso de escritura: `sectorista`, `direccion_oaipcs`, `administrador`.

---

## 2 · Máquina de estados

### 2.1 Los cinco estados

Catálogo nuevo `core.cat_estados_seguimiento`:

| id | `codigo` | `nombre` | `categoria` | `es_terminal` | Espejo legado `estado_id` | Fuente obligatoria |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `sin_informacion` | Sin información | Abierto | `false` | `Vigente_Pendiente` (1) | No |
| 2 | `en_proceso` | En proceso | Abierto | `false` | `Vigente_Pendiente` (1) | Sí (compromiso/multisectorial); en acción sensible según madurez |
| 3 | `incumplido` | Incumplido | Abierto | `false` | `Vigente_Vencido` (2) | Sí (compromiso/multisectorial); en acción sensible según madurez |
| 4 | `cumplido` | Cumplido | Cerrado | `true` | `Cumplido` (3) | Sí |
| 5 | `desestimado` | Desestimado | Cerrado | `true` | `Desestimado` (4) | Sí |

**Por qué `incumplido` no es terminal**: un compromiso incumplido puede reprogramarse,
pasar a `en_proceso` o cerrarse como `cumplido`/`desestimado`. Solo `cumplido` y
`desestimado` cierran el ciclo.

### 2.2 Reconciliación con el catálogo de cuatro estados

No se modifica `core.cat_estados_compromiso` ni los códigos que consumen
`lib/db/repos/commitments.ts`, `commitments-validacion.ts`, `estadisticas` y
`analytics.vw_anexo_14`. Se añade:

- Catálogo `core.cat_estados_seguimiento` (5 filas).
- Columna `core.compromisos.estado_seguimiento_id` (FK al catálogo nuevo).
- Trigger `core.fn_compromisos_seguimiento()` `BEFORE INSERT OR UPDATE` que:
  1. Si en `INSERT` falta `estado_seguimiento_id`, lo deriva de `estado_id`.
  2. Si cambia `estado_seguimiento_id`, actualiza `estado_id` al espejo legado.
  3. Si cambia `estado_id` (por ejemplo, por `trg_recalcular_estado_compromiso` o por
     el `PATCH` legado), actualiza `estado_seguimiento_id` al estado nuevo.
  4. Si cambian campos efectivos (ver §2.5), actualiza `fecha_ultima_actualizacion` y
     `version`; si no cambian, los conserva.

**Mapeo legado → nuevo** (backfill de la migración 114):

| `cat_estados_compromiso.codigo` | `estado_seguimiento.codigo` |
| --- | --- |
| `Vigente_Pendiente` | `sin_informacion` |
| `Vigente_Vencido` | `incumplido` |
| `Cumplido` | `cumplido` |
| `Desestimado` | `desestimado` |

**Mapeo nuevo → legado** (trigger y API):

| `estado_seguimiento.codigo` | `cat_estados_compromiso.codigo` |
| --- | --- |
| `sin_informacion` | `Vigente_Pendiente` |
| `en_proceso` | `Vigente_Pendiente` |
| `incumplido` | `Vigente_Vencido` |
| `cumplido` | `Cumplido` |
| `desestimado` | `Desestimado` |

**Cálculo desde hitos** (para compromisos y acciones sensibles con hitos):

| Hitos vigentes | `estado_seguimiento` |
| --- | --- |
| Sin hitos | `sin_informacion` |
| Todos `Desestimado` | `desestimado` |
| Todos `Cumplido`/`Desestimado` y al menos uno `Cumplido` | `cumplido` |
| Alguno `Vencido` | `incumplido` |
| Alguno `Pendiente` (sin vencidos) | `en_proceso` |

El `trg_recalcular_estado_compromiso` existente seguirá actualizando `estado_id`; el
trigger nuevo sincroniza `estado_seguimiento_id`. El repo puede calcular directamente
el estado de 5 valores y dejar que el trigger haga el espejo.

### 2.3 Transiciones

| Desde \ Hacia | `sin_informacion` | `en_proceso` | `incumplido` | `cumplido` | `desestimado` |
| --- | --- | --- | --- | --- | --- |
| `sin_informacion` | Sí (cambio de contenido/fuente) | Sí | Sí | Sí | Sí |
| `en_proceso` | Sí, con `motivo` y rol `direccion_oaipcs`/`administrador` | Sí (cambio de contenido/fuente) | Sí | Sí | Sí |
| `incumplido` | Sí, con `motivo` y rol `direccion_oaipcs`/`administrador` | Sí | Sí (cambio de contenido/fuente) | Sí | Sí |
| `cumplido` (terminal) | Reapertura con `motivoReapertura` y rol `direccion_oaipcs`/`administrador` | Reapertura con `motivoReapertura` y rol `direccion_oaipcs`/`administrador` | Reapertura con `motivoReapertura` y rol `direccion_oaipcs`/`administrador` | Sí (cambio de contenido/fuente) | Reapertura con `motivoReapertura` y rol `direccion_oaipcs`/`administrador` |
| `desestimado` (terminal) | Reapertura con `motivoReapertura` y rol `direccion_oaipcs`/`administrador` | Reapertura con `motivoReapertura` y rol `direccion_oaipcs`/`administrador` | Reapertura con `motivoReapertura` y rol `direccion_oaipcs`/`administrador` | Reapertura con `motivoReapertura` y rol `direccion_oaipcs`/`administrador` | Sí (cambio de contenido/fuente) |

Reglas adicionales:

- **Mismo estado con cambio efectivo** (descripción, fuente, clima, madurez, cadencia):
  permitido; actualiza `fecha_ultima_actualizacion`, `version` y crea corte.
- **Mismo estado sin cambio efectivo**: idempotente; no actualiza fecha, no crea corte,
  no escribe historial.
- **Con hitos**: si el compromiso tiene hitos vigentes, un cambio manual de estado
  requiere `aplicarHitos=true` (misma regla que hoy en `updateCommitment`). Sin
  `aplicarHitos`, el estado se conserva calculado desde los hitos.
- **Reapertura**: solo `direccion_oaipcs` y `administrador`; exige
  `motivoReapertura` no vacío y fuente si el nuevo estado es sustantivo.

### 2.4 Reglas de validación

**Fuente**

- `clase='compromiso'` o `clase='multisectorial'`: si el estado resultante es
  sustantivo (`en_proceso`, `incumplido`, `cumplido`, `desestimado`), debe existir
  `fuente_actualizacion` no vacía **o** `documento_fuente_id` no nulo. Si falta:
  `422 FUENTE_REQUERIDA`.
- `clase='accion_sensible'`: la fuente es opcional. Si `madurez_probatoria='con_evidencia'`,
  debe existir `fuente_actualizacion` o `documento_fuente_id`; si falta:
  `422 FUENTE_REQUERIDA`. Si `madurez_probatoria` es `verbal` o `borrador`, se permite
  sin fuente y la UI muestra «Sin respaldo documental».
- `es_legado=true`: las filas migradas quedan exentas de la regla hasta su primera
  actualización efectiva. En esa primera actualización, si el estado resultante es
  sustantivo, se exige fuente y se pone `es_legado=false`. La UI muestra la insignia
  «Legado sin fuente».
- `fuente_tipo` ∈ `relatoria`, `ayuda_memoria`, `oficio`, `acta`, `otro`.
- `documento_fuente_id` debe existir y ser visible por RLS.

**Cadencia**

- `clase='compromiso'` o `multisectorial`: `cadencia_meses` entero 1–10; por defecto 1
  al crear si no se envía. Fuera de rango: `422 CADENCIA_INVALIDA`.
- `clase='accion_sensible'`: `cadencia_dias` entero 1–21; por defecto 21 al crear.
  Fuera de rango: `422 CADENCIA_INVALIDA`.
- La alerta se calcula con `fecha_ultima_actualizacion_efectiva`:
  - Acción sensible: `dias_sin_actualizacion >= coalesce(cadencia_dias, 21)`.
  - Compromiso/multisectorial: `fecha_efectiva + make_interval(months => coalesce(cadencia_meses, 1)) <= now()`.
- `fecha_ultima_actualizacion_efectiva = greatest(fecha_ultima_actualizacion, max(hitos.actualizado_en))`.
  Un hito movido cuenta como movimiento para la alerta de 21 días.

**Clima social**

- `clima_social` ∈ `alineado`, `tension_latente`, `cuestionado` o `null`.
- `clima_social_nota` texto libre, máximo 500 caracteres.
- Aplica a las tres clases; se guarda en el corte (`compromiso_actualizaciones`) para
  que el diff y el mensaje de retorno lo reflejen.

**Madurez probatoria**

- `madurez_probatoria` ∈ `verbal`, `borrador`, `con_evidencia` o `null`.
- En `accion_sensible`, por defecto `verbal` al crear si no se envía.
- Aplica a registro y a hito (`core.hitos_compromiso.madurez_probatoria`).
- Etiquetas UI: «Reporte verbal», «Borrador», «Con evidencia».
- `con_evidencia` exige fuente; `verbal`/`borrador` muestran «Sin respaldo documental».

**Invariantes por clase**

| Clase | Invariante |
| --- | --- |
| `compromiso` | `caso_id` no nulo; `cadencia_meses` 1–10; `tipo_compromiso` `Actividad`/`PIP`; `unidad_responsable_id` no nulo. |
| `accion_sensible` | `cadencia_dias` 1–21; `unidad_responsable_id` no nulo; `caso_id`/`mesa_id` opcionales; `madurez_probatoria` por defecto `verbal`. |
| `multisectorial` | `mesa_id` no nulo; `cadencia_meses` 1–10; `unidad_responsable_id` no nulo (área líder o OAIPCS); `caso_id` opcional. |

### 2.5 Idempotencia de `fecha_ultima_actualizacion`

**Campos efectivos** (los que disparan cambio):

`estado_seguimiento_id`, `titulo`, `descripcion_inicial`, `descripcion_actual`,
`fuente_tipo`, `fuente_actualizacion`, `documento_fuente_id`, `cadencia_meses`,
`cadencia_dias`, `madurez_probatoria`, `clima_social`, `clima_social_nota`.

**Algoritmo**

1. Cargar la fila actual con `SELECT ... FOR UPDATE`.
2. Normalizar el payload (trim de textos, `null` explícito vs. omitido).
3. Calcular `hash_contenido = sha256(JSON canónico de los campos efectivos)`.
4. Si `hash_contenido` coincide con el actual y `version` coincide:
   - No ejecutar `UPDATE`.
   - No insertar en `compromiso_actualizaciones`.
   - No escribir en `audit.cambios`.
   - Responder `200` con `{ sinCambios: true, compromiso, actualizacion: null }`.
5. Si cambia:
   - `UPDATE core.compromisos` (el trigger fija `fecha_ultima_actualizacion = now()`
     y `version = version + 1`).
   - Insertar `compromiso_actualizaciones` con `version` nueva, `hash_contenido`,
     `origen`, `creado_por`, `creado_en`, `nota`, `propuesta_id` si aplica.
   - Escribir `audit.cambios`.
6. Si llega `idempotencyKey`:
   - Si existe un corte previo con la misma clave y el mismo `hash_contenido`:
     responder `200` con `{ idempotente: true, sinCambios: true, actualizacion }`.
   - Si existe la misma clave con otro `hash_contenido`: `409 IDEMPOTENCY_CONFLICT`.

**Trigger de respaldo**

`core.fn_compromisos_seguimiento()` `BEFORE INSERT OR UPDATE` en `core.compromisos`:

- En `INSERT`: si `fecha_ultima_actualizacion` es nula, la fija en `now()`; si
  `version` es nula, la fija en 1.
- En `UPDATE`: compara `OLD` y `NEW` en los campos efectivos. Si hay cambio, fija
  `fecha_ultima_actualizacion = now()` y `version = OLD.version + 1`. Si no hay cambio,
  conserva `OLD.fecha_ultima_actualizacion` y `OLD.version` aunque el `UPDATE` haya
  tocado otros campos (por ejemplo, `priorizado` o `updated_at`).
- Sincroniza `estado_seguimiento_id` y `estado_id` según §2.2.

Esto garantiza la idempotencia incluso si otro código actualiza `core.compromisos`
sin pasar por el repo nuevo.

### 2.6 Hitos y trazabilidad

- Se conserva `core.cat_estados_hito` (4 estados: `Pendiente`, `Vencido`, `Cumplido`,
  `Desestimado`).
- `core.hitos_compromiso` añade `madurez_probatoria`, `fuente_tipo`,
  `fuente_actualizacion`, `documento_fuente_id`.
- Cada alta, cambio de estado o cambio de contenido relevante de un hito escribe una
  fila en `core.hitos_compromiso_estado_historico` con `fecha_corte`, `estado_id`,
  `observacion`, `registrado_por`, `registrado_en`, `madurez_probatoria`,
  `fuente_tipo`, `fuente_actualizacion`, `documento_fuente_id`.
- Se elimina la restricción única `(hito_id, fecha_corte)` para permitir varios
  movimientos el mismo día; se conserva el `id` UUID y se indexa
  `(hito_id, registrado_en DESC)`.
- La migración 114 siembra una fila inicial por cada hito existente (118) con
  `observacion = 'Estado inicial migrado (114)'`, si no existe historial previo.
- `createHito`, `updateHito` y `deleteHito` escriben el historial en la misma
  transacción. `deleteHito` registra el último estado con `observacion = 'Hito anulado'`.
- La UI de acciones sensibles muestra la línea de tiempo por hito y el historial
  completo del compromiso (cortes + hitos + eventos).

---

## 3 · Modelo de datos y plan de migración

> Todo lo siguiente es propuesta de esquema. No se incluye SQL ejecutable; la
> migración `114_compromisos_tres_clases.sql` se escribirá en la implementación.

### 3.1 Columnas nuevas en `core.compromisos`

| Columna | Tipo | Nulo / default | Restricción / uso |
| --- | --- | --- | --- |
| `clase` | `varchar(20)` | `NOT NULL DEFAULT 'compromiso'` | `CHECK (clase IN ('compromiso','accion_sensible','multisectorial'))`. |
| `titulo` | `varchar(200)` | `NULL` | Backfill `coalesce(nullif(left(accion_compromiso,160),''), codigo_compromiso)`. Obligatorio en altas nuevas. |
| `descripcion_inicial` | `text` | `NULL` | Backfill `accion_compromiso`. Editable por el humano; no la sobrescribe la IA. |
| `descripcion_actual` | `text` | `NULL` | Backfill `accion_compromiso`. Es la que edita el formulario y compara el diff. |
| `fecha_ultima_actualizacion` | `timestamptz` | `NULL` | Backfill `updated_at`. Solo cambia con cambio efectivo. |
| `fuente_tipo` | `varchar(30)` | `NULL` | `CHECK (fuente_tipo IN ('relatoria','ayuda_memoria','oficio','acta','otro'))`. |
| `fuente_actualizacion` | `text` | `NULL` | Referencia verificable (texto, URL, número de oficio/acta). |
| `documento_fuente_id` | `uuid` | `NULL` | FK `core.documentos(id) ON DELETE SET NULL`. |
| `cadencia_meses` | `smallint` | `NULL` | `CHECK (cadencia_meses BETWEEN 1 AND 10)`. Backfill 1 para `clase='compromiso'`. |
| `cadencia_dias` | `smallint` | `NULL` | `CHECK (cadencia_dias BETWEEN 1 AND 21)`. Default 21 para `accion_sensible`. |
| `madurez_probatoria` | `varchar(20)` | `NULL` | `CHECK (madurez_probatoria IN ('verbal','borrador','con_evidencia'))`. |
| `clima_social` | `varchar(20)` | `NULL` | `CHECK (clima_social IN ('alineado','tension_latente','cuestionado'))`. |
| `clima_social_nota` | `text` | `NULL` | Máximo 500 caracteres (validación de API). |
| `estado_seguimiento_id` | `smallint` | `NULL` | FK `core.cat_estados_seguimiento(id)`. Backfill según §2.2. |
| `mesa_id` | `uuid` | `NULL` | FK `core.mesas_dialogo(id) ON DELETE SET NULL`. Origen multisectorial. |
| `es_legado` | `boolean` | `NOT NULL DEFAULT false` | `true` en las filas existentes; exime de fuente hasta la primera actualización. |
| `version` | `integer` | `NOT NULL DEFAULT 1` | Concurrencia optimista y secuencia de cortes. |

**Cambios de nulabilidad**

- `caso_id`: `DROP NOT NULL`. Se conserva la FK `ON DELETE CASCADE`.
- `unidad_responsable_id`: sigue `NOT NULL`; para multisectorial se usa el área líder
  o la unidad OAIPCS por defecto.
- `fecha_inicio`: sigue `NOT NULL`; en altas nuevas se usa `current_date` si no llega.
- `accion_compromiso`: sigue `NOT NULL`; en altas nuevas se usa `descripcion_inicial`
  o `titulo` si no llega el literal original.

**Restricciones nuevas**

- `chk_compromisos_clase`.
- `chk_compromisos_caso_por_clase`: `clase <> 'compromiso' OR caso_id IS NOT NULL`.
- `chk_compromisos_mesa_multisectorial`: `clase <> 'multisectorial' OR mesa_id IS NOT NULL`.
- `chk_compromisos_cadencia_meses`: `cadencia_meses IS NULL OR cadencia_meses BETWEEN 1 AND 10`.
- `chk_compromisos_cadencia_dias`: `cadencia_dias IS NULL OR cadencia_dias BETWEEN 1 AND 21`.
- `chk_compromisos_cadencia_por_clase`:
  - `clase <> 'compromiso' OR cadencia_meses IS NOT NULL`
  - `clase <> 'accion_sensible' OR cadencia_dias IS NOT NULL`
- `chk_compromisos_madurez_probatoria`.
- `chk_compromisos_clima_social`.
- `chk_compromisos_fuente_tipo`.
- `chk_compromisos_version_positiva`: `version > 0`.

### 3.2 Catálogos

**`core.cat_estados_seguimiento`**

| Columna | Tipo | Nulo / default | Nota |
| --- | --- | --- | --- |
| `id` | `smallint` | PK | 1–5. |
| `codigo` | `varchar(20)` | `NOT NULL UNIQUE` | `sin_informacion`, `en_proceso`, `incumplido`, `cumplido`, `desestimado`. |
| `nombre` | `varchar(80)` | `NOT NULL` | Etiqueta editable por Administrador. |
| `categoria` | `varchar(10)` | `NOT NULL` | `Abierto` / `Cerrado`. |
| `es_terminal` | `boolean` | `NOT NULL DEFAULT false` | `cumplido` y `desestimado` en `true`. |
| `orden` | `smallint` | `NOT NULL` | Orden de presentación. |

Semilla: los 5 estados de §2.1.

**Opcional**: `core.cat_tipos_fuente_actualizacion` si se quiere que el Administrador
edite etiquetas de fuente. En esta propuesta `fuente_tipo` usa `CHECK` para no añadir
otra tabla; si se crea el catálogo, `fuente_tipo` pasa a `fuente_tipo_id`.

### 3.3 Tablas nuevas

#### 3.3.1 `core.compromiso_actualizaciones` (cortes inmutables)

| Columna | Tipo | Nulo / default | Nota |
| --- | --- | --- | --- |
| `id` | `uuid` | PK `gen_random_uuid()` | Es el `corte_id` que referencian las propuestas. |
| `compromiso_id` | `uuid` | `NOT NULL` | FK `core.compromisos(id) ON DELETE CASCADE`. |
| `version` | `integer` | `NOT NULL` | Único por compromiso; secuencia 1, 2, 3… |
| `estado_seguimiento_id` | `smallint` | `NOT NULL` | FK `core.cat_estados_seguimiento(id)`. |
| `titulo` | `varchar(200)` | `NULL` | Snapshot. |
| `descripcion_inicial` | `text` | `NULL` | Snapshot. |
| `descripcion_actual` | `text` | `NULL` | Snapshot. |
| `fuente_tipo` | `varchar(30)` | `NULL` | Snapshot. |
| `fuente_actualizacion` | `text` | `NULL` | Snapshot. |
| `documento_fuente_id` | `uuid` | `NULL` | FK `core.documentos(id) ON DELETE SET NULL`. |
| `cadencia_meses` | `smallint` | `NULL` | Snapshot. |
| `cadencia_dias` | `smallint` | `NULL` | Snapshot. |
| `madurez_probatoria` | `varchar(20)` | `NULL` | Snapshot. |
| `clima_social` | `varchar(20)` | `NULL` | Snapshot. |
| `clima_social_nota` | `text` | `NULL` | Snapshot. |
| `hash_contenido` | `text` | `NOT NULL` | SHA-256 del JSON canónico de campos efectivos. |
| `origen` | `varchar(20)` | `NOT NULL` | `CHECK (origen IN ('manual','ia','propuesta_consolidada','migracion'))`. |
| `propuesta_id` | `uuid` | `NULL` | FK `core.compromiso_propuestas(id) ON DELETE SET NULL` (se añade tras crear ambas tablas). |
| `idempotency_key` | `text` | `NULL` | Único parcial `(compromiso_id, idempotency_key)`. |
| `nota` | `text` | `NULL` | Comentario del corte. |
| `creado_por` | `uuid` | `NULL` | FK `core.usuarios(id) ON DELETE SET NULL`. |
| `creado_en` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `nivel_clasificacion` | `smallint` | `NOT NULL DEFAULT 2` | FK `core.cat_clasificacion(nivel)`. |

Restricciones e índices:

- `UNIQUE (compromiso_id, version)`.
- `UNIQUE (compromiso_id, idempotency_key) WHERE idempotency_key IS NOT NULL`.
- `CHECK (version > 0)`.
- Índices: `(compromiso_id, version DESC)`, `(compromiso_id, creado_en DESC)`.
- **Inmutable**: sin políticas de `UPDATE`/`DELETE`; `avisa_app` solo `SELECT`/`INSERT`.

#### 3.3.2 `core.compromiso_propuestas` (propuestas de áreas)

| Columna | Tipo | Nulo / default | Nota |
| --- | --- | --- | --- |
| `id` | `uuid` | PK `gen_random_uuid()` | |
| `compromiso_id` | `uuid` | `NOT NULL` | FK `core.compromisos(id) ON DELETE CASCADE`. |
| `formulario_id` | `uuid` | `NULL` | FK `core.compromiso_formularios(id) ON DELETE SET NULL`. |
| `area_id` | `integer` | `NULL` | FK `core.cat_unidades_organicas(id) ON DELETE SET NULL`. |
| `area_texto` | `varchar(200)` | `NULL` | Para áreas externas sin catálogo. |
| `corte_id` | `uuid` | `NULL` | FK `core.compromiso_actualizaciones(id) ON DELETE SET NULL`; corte base contra el que se propone. |
| `version_base` | `integer` | `NULL` | `version` del compromiso al proponer. |
| `propuesta` | `jsonb` | `NOT NULL` | Campos propuestos (`titulo`, `descripcionActual`, `fuenteActualizacion`, `climaSocial`, `madurezProbatoria`, etc.). |
| `texto_anterior` | `text` | `NULL` | Texto canónico de referencia. |
| `texto_propuesto` | `text` | `NULL` | Texto propuesto principal. |
| `diff` | `jsonb` | `NULL` | Diff estructurado (`resumen`, `campos[]`, `cambios[]`). |
| `estado` | `varchar(20)` | `NOT NULL DEFAULT 'pendiente'` | `CHECK (estado IN ('pendiente','aceptada','rechazada','consolidada','conflicto'))`. |
| `conflicto_id` | `uuid` | `NULL` | FK `core.compromiso_conflictos(id) ON DELETE SET NULL` (se añade tras crear conflictos). |
| `reportado_por` | `varchar(200)` | `NULL` | Nombre de quien envía. |
| `reportado_por_cargo` | `varchar(200)` | `NULL` | Cargo. |
| `idempotency_key` | `text` | `NULL` | Único parcial `(formulario_id, idempotency_key)`. |
| `hash_propuesta` | `text` | `NULL` | Hash del payload para deduplicar. |
| `creado_en` | `timestamptz` | `NOT NULL DEFAULT now()` | `timestamp` de la propuesta. |
| `resuelto_por` | `uuid` | `NULL` | FK `core.usuarios(id) ON DELETE SET NULL`. |
| `resuelto_en` | `timestamptz` | `NULL` | |
| `nota_resolucion` | `text` | `NULL` | |
| `nivel_clasificacion` | `smallint` | `NOT NULL DEFAULT 2` | FK `core.cat_clasificacion(nivel)`. |

Restricciones e índices:

- `CHECK (area_id IS NOT NULL OR (area_texto IS NOT NULL AND length(trim(area_texto)) > 0))`.
- `CHECK (estado IN (...))`.
- Índices: `(compromiso_id, creado_en DESC)`, `(compromiso_id, estado)`, `(corte_id)`,
  `(area_id)`, `(formulario_id)`.
- `UNIQUE (formulario_id, idempotency_key) WHERE idempotency_key IS NOT NULL`.

#### 3.3.3 `core.compromiso_conflictos` (análisis de mediación)

| Columna | Tipo | Nulo / default | Nota |
| --- | --- | --- | --- |
| `id` | `uuid` | PK `gen_random_uuid()` | |
| `compromiso_id` | `uuid` | `NOT NULL` | FK `core.compromisos(id) ON DELETE CASCADE`. |
| `corte_id` | `uuid` | `NULL` | FK `core.compromiso_actualizaciones(id) ON DELETE SET NULL`. |
| `propuesta_ids` | `uuid[]` | `NOT NULL DEFAULT '{}'` | Propuestas en conflicto. |
| `tipo` | `varchar(20)` | `NOT NULL` | `CHECK (tipo IN ('contradiccion','tardia','multiple'))`. |
| `resumen` | `text` | `NULL` | Descripción breve del conflicto. |
| `intereses` | `jsonb` | `NULL` | Array por área: `{ areaId, area, interes, restriccion, fuente, fecha, propuestaId }`. |
| `preguntas` | `jsonb` | `NULL` | Array de 2–3 preguntas concretas para desbloquear. |
| `sintesis` | `text` | `NULL` | Síntesis reconciliada propuesta. |
| `sintesis_propuesta` | `jsonb` | `NULL` | Campos de la síntesis para diff. |
| `estado` | `varchar(20)` | `NOT NULL DEFAULT 'abierto'` | `CHECK (estado IN ('abierto','en_mediacion','resuelto','descartado'))`. |
| `modelo` | `varchar(80)` | `NULL` | Modelo o «determinista». |
| `creado_por` | `uuid` | `NULL` | FK `core.usuarios(id) ON DELETE SET NULL`. |
| `creado_en` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `resuelto_por` | `uuid` | `NULL` | FK `core.usuarios(id) ON DELETE SET NULL`. |
| `resuelto_en` | `timestamptz` | `NULL` | |
| `resolucion` | `text` | `NULL` | Acuerdo final. |
| `nivel_clasificacion` | `smallint` | `NOT NULL DEFAULT 2` | FK `core.cat_clasificacion(nivel)`. |

Índices: `(compromiso_id, estado)`, `(compromiso_id, creado_en DESC)`, GIN opcional
sobre `propuesta_ids`.

#### 3.3.4 `core.compromiso_vinculos` (vínculos suaves)

| Columna | Tipo | Nulo / default | Nota |
| --- | --- | --- | --- |
| `id` | `uuid` | PK `gen_random_uuid()` | |
| `origen_id` | `uuid` | `NOT NULL` | FK `core.compromisos(id) ON DELETE CASCADE`. |
| `destino_id` | `uuid` | `NOT NULL` | FK `core.compromisos(id) ON DELETE CASCADE`. |
| `tipo` | `varchar(20)` | `NOT NULL` | `CHECK (tipo IN ('deriva_de','vinculado_a'))`. |
| `nota` | `text` | `NULL` | |
| `creado_por` | `uuid` | `NULL` | FK `core.usuarios(id) ON DELETE SET NULL`. |
| `creado_en` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `anulado_en` | `timestamptz` | `NULL` | Baja lógica. |
| `anulado_por` | `uuid` | `NULL` | FK `core.usuarios(id) ON DELETE SET NULL`. |
| `motivo_anulacion` | `text` | `NULL` | |
| `nivel_clasificacion` | `smallint` | `NOT NULL DEFAULT 2` | FK `core.cat_clasificacion(nivel)`. |

Restricciones e índices:

- `CHECK (origen_id <> destino_id)`.
- `UNIQUE (origen_id, destino_id, tipo) WHERE anulado_en IS NULL`.
- Índices: `(origen_id)`, `(destino_id)`.

#### 3.3.5 `core.compromiso_ia_propuestas` (auditoría de IA)

| Columna | Tipo | Nulo / default | Nota |
| --- | --- | --- | --- |
| `id` | `uuid` | PK `gen_random_uuid()` | |
| `compromiso_id` | `uuid` | `NOT NULL` | FK `core.compromisos(id) ON DELETE CASCADE`. |
| `hito_id` | `uuid` | `NULL` | FK `core.hitos_compromiso(id) ON DELETE SET NULL`. |
| `conflicto_id` | `uuid` | `NULL` | FK `core.compromiso_conflictos(id) ON DELETE SET NULL`. |
| `tipo` | `varchar(20)` | `NOT NULL` | `CHECK (tipo IN ('actualizacion','hito','conflicto','mensaje_retorno'))`. |
| `entrada` | `jsonb` | `NULL` | Fuentes, instrucción y contexto. |
| `propuesta` | `jsonb` | `NOT NULL` | Campos propuestos, diff y citas. |
| `fuentes` | `jsonb` | `NULL` | Citas/fragmentos con documento, offset y fecha. |
| `modelo` | `varchar(80)` | `NULL` | Nombre del modelo o «determinista». |
| `version_modelo` | `varchar(40)` | `NULL` | |
| `estado` | `varchar(20)` | `NOT NULL DEFAULT 'borrador'` | `CHECK (estado IN ('borrador','aprobada','rechazada','aplicada'))`. |
| `aprobado_por` | `uuid` | `NULL` | FK `core.usuarios(id) ON DELETE SET NULL`. |
| `aprobado_en` | `timestamptz` | `NULL` | |
| `creado_por` | `uuid` | `NULL` | FK `core.usuarios(id) ON DELETE SET NULL`. |
| `creado_en` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `nivel_clasificacion` | `smallint` | `NOT NULL DEFAULT 2` | FK `core.cat_clasificacion(nivel)`. |

Índices: `(compromiso_id, creado_en DESC)`, `(estado)`, `(conflicto_id)`.

### 3.4 Extensiones a tablas existentes

#### 3.4.1 `core.hitos_compromiso`

> **Decisión vigente (migración 103):** los hitos **no llevan fecha ni plazo**. La
> migración 103 retiró `fecha_vencimiento`, `fecha_real`, `fecha_vencimiento_texto` y
> `fecha_real_texto`; la vista del Anexo 14 las expone como `NULL`. Este diseño **no
> reintroduce** fechas de hito. El contrato antiguo que menciona `fecha`/`fechaReal`
> en hitos está desactualizado respecto de la base y del código
> (`HITO_DETAIL_SELECT` ya devuelve `null` en esos campos).

| Columna | Tipo | Nulo / default | Nota |
| --- | --- | --- | --- |
| `madurez_probatoria` | `varchar(20)` | `NULL` | `CHECK (madurez_probatoria IN ('verbal','borrador','con_evidencia'))`. |
| `fuente_tipo` | `varchar(30)` | `NULL` | `CHECK (fuente_tipo IN ('relatoria','ayuda_memoria','oficio','acta','otro'))`. |
| `fuente_actualizacion` | `text` | `NULL` | |
| `documento_fuente_id` | `uuid` | `NULL` | FK `core.documentos(id) ON DELETE SET NULL`. |

#### 3.4.2 `core.hitos_compromiso_estado_historico`

| Columna | Tipo | Nulo / default | Nota |
| --- | --- | --- | --- |
| `madurez_probatoria` | `varchar(20)` | `NULL` | Snapshot del hito al corte. |
| `fuente_tipo` | `varchar(30)` | `NULL` | |
| `fuente_actualizacion` | `text` | `NULL` | |
| `documento_fuente_id` | `uuid` | `NULL` | FK `core.documentos(id) ON DELETE SET NULL`. |

Cambios:

- Eliminar `UNIQUE (hito_id, fecha_corte)` (nombre real verificado:
  `hitos_compromiso_estado_historico_hito_id_fecha_corte_key`).
- Añadir índice `(hito_id, registrado_en DESC)`.
- Backfill inicial de 118 hitos si la tabla está vacía (hoy tiene 0 filas).

#### 3.4.3 `core.compromiso_formularios`

| Columna | Tipo | Nulo / default | Nota |
| --- | --- | --- | --- |
| `clase` | `varchar(20)` | `NOT NULL DEFAULT 'compromiso'` | `CHECK (clase IN ('compromiso','accion_sensible','multisectorial'))`. |
| `tipo` | `varchar(20)` | `NOT NULL DEFAULT 'avance'` | `CHECK (tipo IN ('avance','multisectorial'))`. |
| `mesa_id` | `uuid` | `NULL` | FK `core.mesas_dialogo(id) ON DELETE SET NULL`. |
| `area_id` | `integer` | `NULL` | FK `core.cat_unidades_organicas(id) ON DELETE SET NULL`. |
| `permite_propuestas` | `boolean` | `NOT NULL DEFAULT false` | `true` para multisectorial. |
| `campos_permitidos` | `jsonb` | `NULL` | Array de campos que el área puede proponer. |
| `token_hash` | `text` | `NULL` | `UNIQUE`; hash SHA-256 del token para enlaces nuevos. |
| `usos` | `integer` | `NOT NULL DEFAULT 0` | Contador de envíos. |
| `usos_maximos` | `integer` | `NULL` | Límite opcional. |

Cambios:

- `token` pasa a nullable (`DROP NOT NULL`) para enlaces nuevos que solo guardan hash.
  Los 8 formularios existentes conservan su `token` en claro y siguen funcionando.
- Backfill: `clase='compromiso'`, `tipo='avance'`, `permite_propuestas=false`.
- Índices: `(clase, tipo)`, `(mesa_id)`, `(area_id)`, `(token_hash)`.

#### 3.4.4 `core.compromiso_avance_reportes`

| Columna | Tipo | Nulo / default | Nota |
| --- | --- | --- | --- |
| `propuesta_id` | `uuid` | `NULL` | FK `core.compromiso_propuestas(id) ON DELETE SET NULL`. |
| `corte_id` | `uuid` | `NULL` | FK `core.compromiso_actualizaciones(id) ON DELETE SET NULL`. |
| `area_id` | `integer` | `NULL` | FK `core.cat_unidades_organicas(id) ON DELETE SET NULL`. |
| `tipo` | `varchar(20)` | `NOT NULL DEFAULT 'avance'` | `CHECK (tipo IN ('avance','propuesta'))`. |
| `diff` | `jsonb` | `NULL` | |
| `clima_social` | `varchar(20)` | `NULL` | `CHECK (clima_social IN ('alineado','tension_latente','cuestionado'))`. |
| `madurez_probatoria` | `varchar(20)` | `NULL` | `CHECK (madurez_probatoria IN ('verbal','borrador','con_evidencia'))`. |
| `fuente_tipo` | `varchar(30)` | `NULL` | `CHECK (fuente_tipo IN ('relatoria','ayuda_memoria','oficio','acta','otro'))`. |
| `fuente_actualizacion` | `text` | `NULL` | |
| `documento_fuente_id` | `uuid` | `NULL` | FK `core.documentos(id) ON DELETE SET NULL`. |

Backfill: `tipo='avance'` (hoy 0 filas). Índices: `(compromiso_id, creado_en DESC)`,
`(propuesta_id)`.

### 3.5 Índices

Además de los índices de cada tabla:

- `core.compromisos`:
  - `ix_compromisos_clase` en `(clase)` `WHERE anulado_en IS NULL`.
  - `ix_compromisos_estado_seguimiento` en `(estado_seguimiento_id)`.
  - `ix_compromisos_actualizacion` en `(clase, fecha_ultima_actualizacion)`.
  - `ix_compromisos_mesa` en `(mesa_id)`.
  - `ix_compromisos_clima` en `(clima_social)` `WHERE anulado_en IS NULL`.
- `core.hitos_compromiso`:
  - `ix_hitos_compromiso_actualizado` en `(compromiso_id, actualizado_en DESC)`.
- `core.compromiso_formularios`:
  - `ix_compromiso_formularios_clase_tipo` en `(clase, tipo)`.
- `core.compromiso_propuestas`:
  - `ix_compromiso_propuestas_compromiso_estado` en `(compromiso_id, estado)`.
- `core.compromiso_conflictos`:
  - `ix_compromiso_conflictos_compromiso_estado` en `(compromiso_id, estado)`.

### 3.6 RLS y privilegios

**Patrón general** (el mismo de la migración 94 para `compromiso_formularios` y
`compromiso_avance_reportes`):

- `ENABLE ROW LEVEL SECURITY` y `FORCE ROW LEVEL SECURITY`.
- `p_clasificacion` (SELECT): `nivel_clasificacion <= core.clasificacion_max()`.
- `p_insert` (INSERT): `core.clasificacion_max() >= 2 AND nivel_clasificacion <= core.clasificacion_max()`.
- `p_update` (UPDATE): `core.clasificacion_max() >= 2 AND nivel_clasificacion <= core.clasificacion_max()`.
- `p_delete` (DELETE): `core.clasificacion_max() >= 3 AND nivel_clasificacion <= core.clasificacion_max()`.
- `r_rol_insert` (restrictiva): `core.puede_crear()`.
- `r_rol_update` (restrictiva): `core.puede_editar()`.
- `r_rol_delete` (restrictiva): `core.puede_eliminar()`.
- `r_herencia` (restrictiva, para tablas hijas): existe el compromiso padre visible:
  `EXISTS (SELECT 1 FROM core.compromisos hp WHERE hp.id = compromiso_id AND hp.nivel_clasificacion <= core.clasificacion_max())`.
  Para `compromiso_vinculos`, se exige visibilidad de ambos extremos.

**Particularidades**

| Tabla | Políticas | Privilegios `avisa_app` |
| --- | --- | --- |
| `core.compromiso_actualizaciones` | Solo `SELECT` e `INSERT`; sin `UPDATE`/`DELETE`. | `SELECT, INSERT`. |
| `core.compromiso_propuestas` | `SELECT`, `INSERT`, `UPDATE`; sin `DELETE`. | `SELECT, INSERT, UPDATE`. |
| `core.compromiso_conflictos` | `SELECT`, `INSERT`, `UPDATE`; sin `DELETE`. | `SELECT, INSERT, UPDATE`. |
| `core.compromiso_vinculos` | `SELECT`, `INSERT`, `UPDATE` (baja lógica); sin `DELETE` físico. La política de `SELECT` añade `anulado_en IS NULL` (o el repo filtra siempre). | `SELECT, INSERT, UPDATE`. |
| `core.compromiso_ia_propuestas` | `SELECT`, `INSERT`, `UPDATE` (aprobación); sin `DELETE`. | `SELECT, INSERT, UPDATE`. |
| `core.cat_estados_seguimiento` | `SELECT` para todos; `UPDATE` para Administrador. | `SELECT, UPDATE`. |
| `core.compromiso_formularios` | Políticas existentes + `r_rol_insert` si falta. | `SELECT, INSERT, UPDATE, DELETE` (existente). |
| `core.compromiso_avance_reportes` | Políticas existentes. | `SELECT, INSERT, UPDATE, DELETE` (existente). |

**Endurecimiento del rol de servicio público**

El endpoint público actual usa `rolCodigo='servicio_agente'` (que tiene
`puede_editar=true`). Para que un token público no pueda, por error de código, escribir
el canónico:

- Añadir una política restrictiva `r_sin_update_servicio` en `core.compromisos` para
  `UPDATE`: `core.rol_actual() <> 'servicio_agente'`.
- Añadir la misma restrictiva en `core.compromiso_propuestas` y
  `core.compromiso_conflictos` para `UPDATE`.
- Verificar que ningún flujo interno use `servicio_agente` para actualizar
  compromisos (hoy el formulario público solo inserta reportes; el flujo de alertas
  actualiza alertas, no compromisos).
- Alternativa recomendada a medio plazo: crear un rol de base dedicado `avisa_publico`
  con `SELECT` acotado e `INSERT` solo en `compromiso_propuestas` y
  `compromiso_avance_reportes`. Si se crea, el endpoint público lo usa en lugar de
  `servicio_agente`.

**Privilegios**

- `avisa_app`: `SELECT, INSERT, UPDATE, DELETE` en tablas mutables nuevas;
  `SELECT, INSERT` en `compromiso_actualizaciones`; `SELECT, UPDATE` en
  `cat_estados_seguimiento`; `SELECT` en la vista nueva.
- No se otorgan privilegios a `PUBLIC`.

### 3.7 Vistas

**Preservar `analytics.vw_anexo_14_seguimiento_compromisos`**

- Mantener exactamente las columnas, orden y tipos actuales.
- Añadir `WHERE c.clase = 'compromiso'` para que las otras clases no entren en la
  matriz del Anexo 14 aunque tengan caso.
- Conservar las opciones de la vista (dueño, privilegios, `security_invoker` si
  aplica).

**Nueva vista operativa `analytics.vw_compromisos_alertas_actualizacion`**

- `WITH (security_invoker = true)` para que la RLS de `core.compromisos` aplique.
- Columnas: `compromiso_id`, `codigo_compromiso`, `clase`, `titulo`,
  `estado_seguimiento`, `fecha_ultima_actualizacion`,
  `fecha_ultima_actualizacion_efectiva`, `cadencia_meses`, `cadencia_dias`,
  `dias_sin_actualizacion`, `alerta_actualizacion`, `clima_social`,
  `madurez_probatoria`, `priorizado`, `unidad_responsable_id`, `unidad_siglas`,
  `mesa_id`.
- `fecha_ultima_actualizacion_efectiva = greatest(c.fecha_ultima_actualizacion, max(h.actualizado_en))`.
- `alerta_actualizacion`:
  - `accion_sensible`: `dias_sin_actualizacion >= coalesce(cadencia_dias, 21)`.
  - `compromiso`/`multisectorial`: `fecha_efectiva + make_interval(months => coalesce(cadencia_meses, 1)) <= now()`.
- `WHERE c.anulado_en IS NULL`.

### 3.8 Migración 114: pasos ordenados

Archivo propuesto: `migration/114_compromisos_tres_clases.sql`. Aditiva e idempotente.
No se aplica en este diseño. La numeración es 114 porque
`migration/113_extraccion_mensajes.sql` (presente en el árbol de trabajo sin
seguimiento) ocupa el 113; no se toca ese archivo.

1. `BEGIN`.
2. Crear `core.cat_estados_seguimiento` y sembrar los 5 estados.
3. Alterar `core.compromisos`:
   - Añadir columnas nuevas (`ADD COLUMN IF NOT EXISTS`).
   - `ALTER COLUMN caso_id DROP NOT NULL`.
   - Añadir restricciones con guardas (`DO $$ ... IF NOT EXISTS ...`).
   - Backfill: `clase='compromiso'`, `es_legado=true`, `titulo`,
     `descripcion_inicial`, `descripcion_actual`, `fecha_ultima_actualizacion`,
     `cadencia_meses=1`, `version=1`, `estado_seguimiento_id` según §2.2.
   - Índices.
4. Crear `core.compromiso_actualizaciones`, `core.compromiso_propuestas`,
   `core.compromiso_conflictos`, `core.compromiso_vinculos`,
   `core.compromiso_ia_propuestas`.
   - Añadir FKs circulares (`compromiso_actualizaciones.propuesta_id`,
     `compromiso_propuestas.conflicto_id`) después de crear ambas tablas.
5. Alterar `core.hitos_compromiso` y `core.hitos_compromiso_estado_historico`:
   - Añadir columnas.
   - Eliminar la restricción única `(hito_id, fecha_corte)`.
   - Añadir índice `(hito_id, registrado_en DESC)`.
   - Backfill inicial de historial para los 118 hitos si no existe.
6. Alterar `core.compromiso_formularios` y `core.compromiso_avance_reportes`:
   - Añadir columnas; `token` nullable; backfill `clase='compromiso'`,
     `tipo='avance'`.
7. Crear trigger `core.fn_compromisos_seguimiento()` y `tg_compromisos_seguimiento`
   `BEFORE INSERT OR UPDATE` en `core.compromisos`.
8. RLS: habilitar/forzar y crear políticas en todas las tablas nuevas; añadir
   restrictivas de servicio público.
9. Privilegios a `avisa_app`.
10. Recrear `analytics.vw_anexo_14_seguimiento_compromisos` con el filtro de clase;
    crear `analytics.vw_compromisos_alertas_actualizacion`.
11. `INSERT INTO core.migracion_log (clave) VALUES ('114_compromisos_tres_clases') ON CONFLICT DO NOTHING`.
12. `COMMIT`.
13. Comentario de reversión manual (fuera de la transacción): orden inverso, con
    advertencia de que las columnas nuevas y tablas nuevas se pueden retirar, pero los
    datos de negocio migrados a `estado_seguimiento_id` y los cortes no se recuperan
    si se borran.

### 3.9 Preservación de datos y vistas existentes

- Las 56 filas de `core.compromisos` conservan `id`, `codigo_compromiso`,
  `accion_compromiso`, `estado_id`, `caso_id`, `unidad_responsable_id`, hitos,
  formularios y reportes.
- `estado_id` no se modifica en el backfill; se conserva el valor legado. El nuevo
  `estado_seguimiento_id` se deriva.
- `analytics.vw_anexo_14_seguimiento_compromisos` conserva sus columnas; solo se
  añade el filtro de clase.
- `core.compromiso_formularios` existentes (8) conservan `token` y `filtros`; siguen
  funcionando en `/formulario-compromisos/:token`.
- `core.compromiso_avance_reportes` existentes (0) no se tocan.
- `core.hitos_compromiso` existentes (118) conservan sus campos; se les añade
  `madurez_probatoria=null` y una fila inicial de historial.
- La papelera (`anulados=true`) sigue funcionando; las filas anuladas reciben
  `clase='compromiso'`.

### 3.10 Separación núcleo vs. extensiones internas en la migración

La migración 114 se organiza en secciones comentadas:

| Sección | Objetos | Clasificación |
| --- | --- | --- |
| A | `clase`, `titulo`, `descripcion_*`, `fecha_ultima_actualizacion`, `fuente_*`, `cadencia_*`, `madurez_probatoria`, `clima_social`, `caso_id` nullable, `mesa_id`, `es_legado`, `version`, `estado_seguimiento_id`, `cat_estados_seguimiento`, `compromiso_actualizaciones`, `compromiso_vinculos`, extensiones de hitos e historial, trigger de estado/idempotencia, vista de alertas. | **Núcleo interoperable** (entregable a OGTI). |
| B | `compromiso_formularios` (extensiones), `compromiso_avance_reportes` (extensiones), `compromiso_propuestas`, `compromiso_conflictos`, `compromiso_ia_propuestas`, `token_hash`, políticas de servicio público. | **Extensión interna OAIPCS** (flujo operativo). |

Si el equipo necesita congelar el núcleo para la entrega a OGTI, la sección B puede
moverse a `migration/115_compromisos_flujo_interno.sql` sin cambiar la sección A. La
API y la SPA deben tolerar la ausencia de las tablas de la sección B (feature flag
`compromisos.flujo_interno` en `core.feature_flags`).

---

## 4 · Contrato de API

### 4.1 Convenciones

Se mantienen las convenciones de `docs/07_frontend/angular/CONTRATO_API_SPA.md`:

- Prefijo `/api/v1`; sesión por cookie `avisa_session`; `requireSession`.
- Sobre paginado `{ items, total, page, pageSize, pagina, tamanoPagina, generatedAt }`.
- Error `{ detail, code }`; 401 `NO_SESSION`; 403 sin `code` para permisos (o
  `SIN_PERMISO` cuando la ruta lo distingue); 404 `NOT_FOUND`; 409 para conflictos;
  422 para validación de dominio.
- Fechas `YYYY-MM-DD`; booleanos tolerantes en query.
- Toda consulta dentro de `withSession({ usuarioId, rolCodigo })` para RLS.
- La API impone autorización; la SPA solo oculta controles.

### 4.2 Endpoints

| Método | Ruta | Propósito | Roles |
| --- | --- | --- | --- |
| `GET` | `/api/v1/commitments` | Listado; nuevos filtros `clase`, `estadoSeguimiento`, `climaSocial`, `madurezProbatoria`, `alertaActualizacion`, `mesa`, `area`, `vinculo`. `clase` por defecto `compromiso`; `clase=all` para tablero político. | Lectura autenticada con RLS. |
| `GET` | `/api/v1/commitments/resumen` | Conteos; añade `clase`, `porEstadoSeguimiento`, `alertasActualizacion`, `porClima`. | Lectura. |
| `GET` | `/api/v1/commitments/estadisticas` | Estadísticas; añade `clase`. | Lectura. |
| `POST` | `/api/v1/commitments` | Alta; acepta `clase` y campos nuevos. | `puede_editar`; clases nuevas: `sectorista`, `direccion_oaipcs`, `administrador`. |
| `GET` | `/api/v1/commitments/{id}` | Detalle; `?incluir=hitos,vinculos,actualizaciones,propuestas,conflictos,alerta`. | Lectura. |
| `PATCH` | `/api/v1/commitments/{id}` | Edición general; acepta campos nuevos y `version`. | `puede_editar`; reapertura terminal: `direccion_oaipcs`/`administrador`. |
| `DELETE` | `/api/v1/commitments/{id}` | Baja lógica con `{ motivo }`. | `puede_eliminar`. |
| `POST` | `/api/v1/commitments/{id}/restaurar` | Restauración. | `puede_eliminar`. |
| `POST` | `/api/v1/commitments/{id}/actualizaciones` | **Actualización idempotente** con corte y validación de fuente/cadencia/clima/madurez. | `sectorista`, `direccion_oaipcs`, `administrador`. |
| `GET` | `/api/v1/commitments/{id}/actualizaciones` | Lista de cortes. | Lectura. |
| `GET` | `/api/v1/commitments/{id}/actualizaciones/{actualizacionId}` | Detalle de corte. | Lectura. |
| `GET` | `/api/v1/commitments/{id}/hitos` | Lista de hitos con madurez/fuente e historial opcional. | Lectura. |
| `POST` | `/api/v1/commitments/{id}/hitos` | Alta de hito; campos extendidos; escribe historial. | `puede_escribir_hitos` (sectorista/direccion/admin para el flujo nuevo). |
| `PATCH` | `/api/v1/commitments/{id}/hitos/{hitoId}` | Edición de hito; escribe historial si cambia estado/contenido. | Igual. |
| `DELETE` | `/api/v1/commitments/{id}/hitos/{hitoId}` | Baja lógica; registra historial. | `puede_eliminar` (o `puede_escribir_hitos` según matriz actual). |
| `GET` | `/api/v1/commitments/{id}/hitos/{hitoId}/historico` | Historial de estados del hito. | Lectura. |
| `GET` | `/api/v1/commitments/{id}/vinculos` | Vínculos salientes/entrantes. | Lectura. |
| `POST` | `/api/v1/commitments/{id}/vinculos` | Crea vínculo `deriva_de`/`vinculado_a`. | `sectorista`, `direccion_oaipcs`, `administrador`. |
| `DELETE` | `/api/v1/commitments/{id}/vinculos/{vinculoId}` | Baja lógica del vínculo. | Igual. |
| `POST` | `/api/v1/commitments/formularios` | Crea enlace; extensiones multisectorial y `token_hash`. | `sectorista`, `direccion_oaipcs`, `administrador`. |
| `GET` | `/api/v1/formularios/compromisos/{token}` | Formulario público; información previa y alcance. | Público por token. |
| `POST` | `/api/v1/formularios/compromisos/{token}` | Envío público; avance o propuesta multisectorial. | Público por token. |
| `GET` | `/api/v1/commitments/{id}/propuestas` | Bandeja de propuestas del compromiso. | Lectura interna. |
| `GET` | `/api/v1/commitments/{id}/propuestas/{propuestaId}` | Detalle con diff. | Lectura interna. |
| `POST` | `/api/v1/commitments/{id}/propuestas/{propuestaId}/consolidar` | Consolida propuesta en corte canónico. | `sectorista`, `direccion_oaipcs`, `administrador`. |
| `POST` | `/api/v1/commitments/{id}/propuestas/{propuestaId}/rechazar` | Rechaza propuesta con motivo. | Igual. |
| `GET` | `/api/v1/commitments/{id}/conflictos` | Lista de conflictos y mediación. | Lectura interna. |
| `POST` | `/api/v1/commitments/{id}/conflictos/{conflictoId}/mediacion` | Genera preparación de mediación (intereses/restricciones, preguntas, síntesis). | `sectorista`, `direccion_oaipcs`, `administrador`. |
| `POST` | `/api/v1/commitments/{id}/conflictos/{conflictoId}/resolver` | Registra resolución; opcionalmente consolida. | Igual. |
| `POST` | `/api/v1/commitments/{id}/ia/propuestas` | Genera propuestas IA (determinista + LLM opcional), sin escribir. | `sectorista`, `direccion_oaipcs`, `administrador`, `analista_cualitativo`. |
| `POST` | `/api/v1/commitments/{id}/ia/propuestas/{propuestaId}/aplicar` | Aplica campos aprobados por humano. | `sectorista`, `direccion_oaipcs`, `administrador`. |
| `POST` | `/api/v1/commitments/{id}/ia/mensaje-retorno` | Redacta mensaje de retorno desde el corte aprobado. | `sectorista`, `direccion_oaipcs`, `administrador`. |

### 4.3 Listado, detalle, alta y edición

**`GET /api/v1/commitments`**

Query nueva:

- `clase`: `compromiso` (default), `accion_sensible`, `multisectorial`, `all`.
- `estadoSeguimiento`: `sin_informacion`, `en_proceso`, `incumplido`, `cumplido`,
  `desestimado`.
- `climaSocial`: `alineado`, `tension_latente`, `cuestionado`.
- `madurezProbatoria`: `verbal`, `borrador`, `con_evidencia`.
- `alertaActualizacion`: booleano tolerante (`true/1/si/sí/on`).
- `mesa`: código de mesa (existente) o `mesaId` UUID.
- `area`: siglas de unidad responsable.
- `vinculo`: `deriva_de`/`vinculado_a` con `vinculoId` opcional.

Cada item añade:

```json
{
  "clase": "compromiso",
  "titulo": "…",
  "descripcionInicial": "…",
  "descripcionActual": "…",
  "estadoSeguimiento": "en_proceso",
  "estadoSeguimientoTerminal": false,
  "fechaUltimaActualizacion": "2026-12-20T15:00:00.000Z",
  "fechaUltimaActualizacionEfectiva": "2026-12-20T15:00:00.000Z",
  "diasSinActualizacion": 8,
  "alertaActualizacion": false,
  "fuenteTipo": "relatoria",
  "fuenteActualizacion": "Relatoría de la reunión del 20-12-2026",
  "documentoFuenteId": null,
  "cadenciaMeses": 1,
  "cadenciaDias": null,
  "madurezProbatoria": null,
  "climaSocial": "alineado",
  "climaSocialNota": null,
  "mesaId": null,
  "version": 3,
  "esLegado": false
}
```

Se conservan los campos actuales (`id`, `codigo`, `accion`, `estado`, `terminal`,
`unidad`, `institucionSiglas`, `hitos`, `ultimaActualizacion`, etc.) para no romper la
SPA existente.

**`GET /api/v1/commitments/{id}`**

Devuelve `{ commitment, caso, documentoOrigen, mesa, hitos, vinculos, actualizaciones,
propuestas, conflictos, alertaActualizacion, politicaFuente, generatedAt }`. Los
arreglos pesados (`actualizaciones`, `propuestas`, `conflictos`) solo se incluyen si
`?incluir=` los pide; por defecto `hitos,vinculos,alerta`.

**`POST /api/v1/commitments`**

Body mínimo por clase:

```json
{
  "clase": "compromiso",
  "casoCode": "CS-…",
  "accion": "Texto literal del acuerdo",
  "titulo": "Título breve",
  "descripcionInicial": "Descripción inicial",
  "unidad": "OAIPCS",
  "estadoSeguimiento": "sin_informacion",
  "cadenciaMeses": 1,
  "climaSocial": "alineado"
}
```

- `compromiso`: `casoCode`/`casoId` obligatorio; `accion` obligatoria; `unidad` se
  hereda del caso si falta; `cadenciaMeses` 1–10 (default 1).
- `accion_sensible`: `unidad` obligatoria; `casoCode`/`casoId` y `mesaId` opcionales;
  `cadenciaDias` 1–21 (default 21); `madurezProbatoria` default `verbal`.
- `multisectorial`: `mesaId` obligatorio; `unidad` opcional (default OAIPCS o área
  líder); `casoId` se hereda de `mesas_dialogo.caso_id` si falta; `cadenciaMeses` 1–10.
- `accion_compromiso` se rellena con `accion` si llega; si no, con
  `descripcionInicial` o `titulo`.
- `descripcion_inicial` se rellena con `descripcionInicial` o `accion`.
- `descripcion_actual` se rellena con `descripcionActual` o `descripcionInicial`.
- `estado_seguimiento_id` se resuelve por código; si falta, `sin_informacion`.
- `estado_id` legado se sincroniza por trigger.
- `codigo_compromiso`:
  - `compromiso`: `${caso.codigo}_COMP###` (existente).
  - `multisectorial`: `${mesa.codigo}_COMP###`.
  - `accion_sensible`: `AS-${YYYY}_COMP###` (cumple `_COMP[0-9]{3}$`).

**`PATCH /api/v1/commitments/{id}`**

Acepta los campos nuevos y los existentes. Reglas:

- `version` opcional; si llega y no coincide: `409 VERSION_CONFLICTO` con el detalle
  actual.
- `estadoSeguimiento` y `estado` pueden convivir; si llegan ambos, gana
  `estadoSeguimiento`.
- Validaciones de §2.4.
- Si no hay cambios efectivos: `400 SIN_CAMBIOS` (comportamiento legado) o `200` con
  `sinCambios: true` si se usa `POST /actualizaciones`. Documentar la diferencia.

### 4.4 Actualización idempotente

**`POST /api/v1/commitments/{id}/actualizaciones`**

Body:

```json
{
  "version": 3,
  "idempotencyKey": "uuid-opcional",
  "estadoSeguimiento": "en_proceso",
  "titulo": "…",
  "descripcionActual": "…",
  "fuenteTipo": "relatoria",
  "fuenteActualizacion": "Relatoría 20-12-2026",
  "documentoFuenteId": null,
  "cadenciaMeses": 1,
  "cadenciaDias": null,
  "madurezProbatoria": null,
  "climaSocial": "tension_latente",
  "climaSocialNota": "…",
  "nota": "Actualización de diciembre",
  "aplicarHitos": false,
  "motivoReapertura": null
}
```

Respuesta `200`:

```json
{
  "compromiso": { "id": "…", "version": 4, "estadoSeguimiento": "en_proceso", "…": "…" },
  "actualizacion": {
    "id": "corte-uuid",
    "version": 4,
    "estadoSeguimiento": "en_proceso",
    "descripcionActual": "…",
    "fuenteActualizacion": "…",
    "climaSocial": "tension_latente",
    "hashContenido": "…",
    "origen": "manual",
    "creadoEn": "2026-12-28T…"
  },
  "sinCambios": false,
  "idempotente": false
}
```

Si no hay cambio efectivo: `200` con `sinCambios: true`, `actualizacion: null`, y el
compromiso actual sin tocar `fechaUltimaActualizacion` ni `version`.

Errores: `422 FUENTE_REQUERIDA`, `422 CADENCIA_INVALIDA`, `422 ESTADO_INVALIDO`,
`422 TRANSICION_INVALIDA`, `422 CLIMA_INVALIDO`, `422 MADUREZ_INVALIDA`,
`409 VERSION_CONFLICTO`, `409 IDEMPOTENCY_CONFLICT`.

### 4.5 Hitos e historial

**`POST /api/v1/commitments/{id}/hitos`**

Body extendido:

```json
{
  "descripcion": "…",
  "estado": "Pendiente",
  "responsableTexto": "…",
  "unidad": "DCI",
  "madurezProbatoria": "borrador",
  "fuenteTipo": "oficio",
  "fuenteActualizacion": "Oficio 123-2026",
  "documentoFuenteId": null,
  "observacion": "Alta del hito"
}
```

- `estado` por defecto `Pendiente`.
- `madurezProbatoria` por defecto `verbal` en acciones sensibles; `null` en otras.
- No se envían fechas de hito: la migración 103 retiró esas columnas. La fecha de
  movimiento del hito es `actualizado_en` y alimenta la alerta de cadencia.
- Escribe una fila en `hitos_compromiso_estado_historico`.
- Recalcula el estado del compromiso (trigger existente + sincronización).

**`PATCH /api/v1/commitments/{id}/hitos/{hitoId}`**

- Acepta los campos existentes (`descripcion`, `estado`, `responsableTexto`) y los
  nuevos (`unidad`, `madurezProbatoria`, `fuenteTipo`, `fuenteActualizacion`,
  `documentoFuenteId`, `observacion`).
- No acepta `fecha`, `fechaTexto`, `fechaReal` ni `fechaRealTexto`: esas columnas no
  existen tras la migración 103. Si llegan, se ignoran o se responde
  `422 INVALID_INPUT` según el contrato que se fije; se recomienda ignorarlas para no
  romper clientes antiguos.
- Si cambia `estado` o contenido relevante, inserta historial.
- Si no hay cambios, responde `200` con `sinCambios: true` (no toca `actualizado_en`).

**`GET /api/v1/commitments/{id}/hitos/{hitoId}/historico`**

Devuelve `{ hitoId, items: [{ id, fechaCorte, estado, observacion, registradoPor,
registradoPorNombre, registradoEn, madurezProbatoria, fuenteTipo,
fuenteActualizacion, documentoFuenteId }] }`.

### 4.6 Vínculos

**`POST /api/v1/commitments/{id}/vinculos`**

```json
{ "destinoId": "uuid-o-codigo", "tipo": "deriva_de", "nota": "…" }
```

- Resuelve `destinoId` por UUID o `codigo_compromiso`.
- Rechaza auto-vínculo (`422 VINCULO_INVALIDO`), duplicado (`409 VINCULO_DUPLICADO`),
  destino inexistente o no visible (`404 NOT_FOUND`).
- Devuelve `{ id, origenId, destinoId, tipo, nota, creadoEn, direccion }`.

**`GET /api/v1/commitments/{id}/vinculos`**

Devuelve `{ items: [{ id, tipo, direccion, otro: { id, codigo, clase, titulo,
estadoSeguimiento }, nota, creadoEn }] }`.

**`DELETE /api/v1/commitments/{id}/vinculos/{vinculoId}`**

Body `{ motivo? }`; marca `anulado_en`, `anulado_por`, `motivo_anulacion`; audita.

### 4.7 Multisectorial: enlaces, propuestas públicas, diff y consolidación

**Crear enlace**

`POST /api/v1/commitments/formularios` body:

```json
{
  "titulo": "Actualización de compromisos multisectoriales — Mesa OAIPCS-005",
  "clase": "multisectorial",
  "tipo": "multisectorial",
  "mesaId": "uuid-mesa",
  "areaId": 12,
  "permitePropuestas": true,
  "camposPermitidos": ["descripcionActual", "fuenteActualizacion", "climaSocial", "madurezProbatoria"],
  "filtros": { "clase": "multisectorial", "mesa": "OAIPCS-005", "compromisos": ["uuid-1", "uuid-2"] },
  "expiraEn": "2027-01-31"
}
```

Respuesta `201`: `{ id, token, url, titulo, clase, tipo, mesaId, areaId,
permitePropuestas, camposPermitidos, creadoEn, expiraEn, activo }`. El `token` se
devuelve una sola vez; para enlaces nuevos se guarda `token_hash` y `token` queda
`null`. Para enlaces existentes se sigue guardando `token`.

**GET público**

`GET /api/v1/formularios/compromisos/{token}`:

```json
{
  "formulario": { "id": "…", "titulo": "…", "clase": "multisectorial", "tipo": "multisectorial", "creadoEn": "…", "expiraEn": "…", "area": { "id": 12, "siglas": "DCI", "nombre": "…" }, "mesa": { "id": "…", "codigo": "OAIPCS-005", "titulo": "…" }, "camposPermitidos": ["descripcionActual", "…"] },
  "compromisos": [
    {
      "id": "…", "codigo": "OAIPCS-005_COMP001", "titulo": "…",
      "descripcionInicial": "…", "descripcionActual": "…",
      "estadoSeguimiento": "en_proceso",
      "fuenteActualizacion": "…", "climaSocial": "…", "madurezProbatoria": "…",
      "fechaUltimaActualizacion": "…", "version": 3,
      "ultimoCorte": { "id": "…", "version": 3, "creadoEn": "…" }
    }
  ],
  "total": 2
}
```

No se exponen propuestas de otras áreas ni campos internos (priorizado, validación,
auditoría, PII). El alcance se recalcula siempre con `filtros` y `mesaId`/`areaId`.

**POST público**

`POST /api/v1/formularios/compromisos/{token}`:

```json
{
  "reportadoPor": "Nombre Apellido",
  "reportadoPorCargo": "Director de …",
  "areaId": 12,
  "propuestas": [
    {
      "compromisoId": "uuid",
      "corteId": "uuid-corte-base",
      "idempotencyKey": "uuid-opcional",
      "campos": {
        "descripcionActual": "Texto propuesto…",
        "fuenteActualizacion": "Oficio 123-2026",
        "climaSocial": "tension_latente",
        "madurezProbatoria": "borrador"
      },
      "textoPropuesto": "Texto propuesto…"
    }
  ]
}
```

Reglas:

- Valida token activo, no expirado, `usos < usos_maximos` si existe.
- Valida que cada `compromisoId` pertenezca al alcance del formulario.
- `areaId`: si el formulario tiene `area_id`, se usa ese; si no, se acepta el del body
  si está en `cat_unidades_organicas`; si no, `area_texto` con `reportadoPor`.
- `corteId`: si no llega, se usa el último corte canónico; si llega y no es el último,
  se marca conflicto `tardia`.
- Calcula `diff` servidor-side entre `texto_anterior` (canónico) y `texto_propuesto`.
- Inserta en `compromiso_propuestas` con `estado='pendiente'`; no toca
  `core.compromisos`.
- Detecta conflictos (§4.8) y crea/actualiza `compromiso_conflictos`.
- Devuelve `201`:

```json
{
  "ok": true,
  "propuestas": [
    { "id": "…", "compromisoId": "…", "areaId": 12, "corteId": "…", "estado": "pendiente", "diff": { "resumen": "…", "campos": [] }, "conflictoId": null }
  ],
  "conflictos": []
}
```

**Bandeja de propuestas (interna)**

- `GET /api/v1/commitments/{id}/propuestas?estado=pendiente`:
  `{ items: [{ id, area, areaTexto, corteId, versionBase, estado, diff, textoAnterior,
  textoPropuesto, reportadoPor, reportadoPorCargo, creadoEn, conflictoId }], total }`.
- `GET /api/v1/commitments/{id}/propuestas/{propuestaId}`: detalle con `diff` completo.
- `POST .../consolidar` body `{ version, camposAprobados?, nota? }`:
  - Valida `version` actual; si no coincide, `409 VERSION_CONFLICTO`.
  - Construye el payload canónico con los campos aprobados (o todos los de la
    propuesta si no se especifica).
  - Llama a la lógica de `POST /actualizaciones` con `origen='propuesta_consolidada'`
    y `propuesta_id`.
  - Marca la propuesta `consolidada`, `resuelto_por`, `resuelto_en`.
  - Si el conflicto asociado queda sin propuestas pendientes, lo marca `resuelto`.
  - Audita.
- `POST .../rechazar` body `{ motivo }`: marca `rechazada`, `nota_resolucion`; audita.

### 4.8 IA: propuestas, aplicación, mediación y mensaje de retorno

**Propuestas IA**

`POST /api/v1/commitments/{id}/ia/propuestas`:

```json
{
  "tipo": "actualizacion",
  "hitoId": null,
  "instruccion": "Actualiza con la relatoría adjunta",
  "fuentes": [
    { "tipo": "documento", "documentoId": "uuid-doc" },
    { "tipo": "texto", "titulo": "Nota de reunión", "texto": "…", "fecha": "2026-12-20" }
  ]
}
```

Respuesta `200`:

```json
{
  "propuestaId": "uuid",
  "tipo": "actualizacion",
  "politicaFuente": {
    "clase": "compromiso",
    "requiereFuente": true,
    "mensaje": "Todo estado sustantivo exige fuente verificable (relatoría, ayuda memoria, oficio o acta)."
  },
  "propuestas": [
    {
      "campo": "descripcionActual",
      "valorAnterior": "…",
      "valorPropuesto": "…",
      "diff": { "resumen": "…", "cambios": [{ "tipo": "agregado", "texto": "…" }] },
      "confianza": "media",
      "citas": [{ "texto": "…", "fuente": "Relatoría 20-12-2026", "documentoId": "uuid-doc", "offset": 120 }],
      "requiereFuente": true,
      "sinEvidencia": false,
      "bloqueado": false
    }
  ],
  "modelo": "determinista",
  "generadoEn": "2026-12-28T…"
}
```

Reglas:

- **Nunca escribe** en `core.compromisos` ni en `core.hitos_compromiso`.
- Guarda la propuesta en `compromiso_ia_propuestas` con `estado='borrador'`,
  `entrada`, `propuesta`, `fuentes`, `modelo`.
- `politicaFuente`:
  - `compromiso`/`multisectorial`: `requiereFuente=true`; si una propuesta no tiene
    cita documental ni fuente declarada de tipo verificable, `bloqueado=true` y la UI
    no permite aplicarla hasta que el usuario agregue fuente.
  - `accion_sensible`: `requiereFuente=false`; si no hay respaldo documental,
    `sinEvidencia=true` y la UI muestra «Sin respaldo documental (reporte verbal /
    borrador)». Si el usuario elige `con_evidencia`, se exige fuente.
- Motor determinista local (reutiliza patrones de `lib/db/repos/extraccion-propuestas.ts`):
  detecta estados, fechas, fuentes, hitos y propone texto. Hook LLM opcional detrás de
  `lib/ia/proveedor.ts` (variable de entorno; si no está configurado, determinista).
- Límites: máximo de fuentes, máximo de caracteres por texto, sin PII innecesaria; no
  se envían documentos completos a un LLM externo sin configuración explícita.

**Aplicar propuesta IA**

`POST /api/v1/commitments/{id}/ia/propuestas/{propuestaId}/aplicar`:

```json
{
  "camposAprobados": ["descripcionActual", "climaSocial"],
  "fuenteTipo": "relatoria",
  "fuenteActualizacion": "Relatoría 20-12-2026",
  "documentoFuenteId": "uuid-doc",
  "madurezProbatoria": null,
  "climaSocial": "tension_latente",
  "version": 3,
  "nota": "Aplicado desde propuesta IA aprobada"
}
```

- Valida `estado='borrador'`, política de fuente y `version`.
- Construye el payload canónico con los campos aprobados y llama a la lógica de
  `POST /actualizaciones` con `origen='ia'`.
- Marca `compromiso_ia_propuestas.estado='aplicada'`, `aprobado_por`, `aprobado_en`.
- Audita. Si el tipo es `hito`, aplica al hito correspondiente y escribe historial.

**Mediación de conflictos**

`POST /api/v1/commitments/{id}/conflictos/{conflictoId}/mediacion`:

```json
{ "propuestaIds": ["uuid-a", "uuid-b"], "instruccion": "Priorizar la versión con fuente" }
```

Respuesta `200`:

```json
{
  "conflictoId": "uuid",
  "estado": "en_mediacion",
  "discrepancias": [
    { "campo": "descripcionActual", "versiones": [
      { "area": "DCI", "propuestaId": "uuid-a", "texto": "…", "fuente": "Oficio 123", "fecha": "2026-12-20" },
      { "area": "DAM", "propuestaId": "uuid-b", "texto": "…", "fuente": null, "fecha": "2026-12-21" }
    ] }
  ],
  "intereses": [
    { "areaId": 12, "area": "DCI", "interes": "Reconocer avance parcial", "restriccion": "No cuenta con presupuesto para cerrar el hito", "fuente": "Oficio 123", "fecha": "2026-12-20", "propuestaId": "uuid-a" },
    { "areaId": 15, "area": "DAM", "interes": "Mantener el compromiso abierto", "restriccion": "Espera validación de otra área", "fuente": null, "fecha": "2026-12-21", "propuestaId": "uuid-b" }
  ],
  "preguntas": [
    "¿Qué restricción concreta impide a DAM aceptar la versión de DCI sobre la descripción?",
    "¿Qué evidencia respalda la fecha/estado propuesto por cada área?",
    "¿Qué redacción intermedia pueden acordar DCI y DAM para cerrar la brecha?"
  ],
  "sintesis": "Texto reconciliado propuesto…",
  "sintesisPropuesta": { "descripcionActual": "…" },
  "modelo": "determinista",
  "generadoEn": "2026-12-28T…"
}
```

- El panel se llama **«Preparador de mediación»**, no solo «síntesis automática».
- Lista explícitamente qué interés o restricción defiende cada área.
- Propone 2 o 3 preguntas concretas para una llamada corta o mesa técnica.
- La síntesis se muestra en diff view; el humano la edita y decide.
- Guarda `intereses`, `preguntas`, `sintesis`, `sintesis_propuesta`, `modelo` en
  `compromiso_conflictos` y pasa `estado='en_mediacion'`.
- Motor determinista: extrae intereses/restricciones de frases clave («no podemos»,
  «sin presupuesto», «pendiente», «requiere», «solo», «hasta», «cuando»); si no
  encuentra, usa plantillas neutras. Hook LLM opcional.

**Resolver conflicto**

`POST /api/v1/commitments/{id}/conflictos/{conflictoId}/resolver`:

```json
{ "sintesis": "Texto acordado…", "propuestaIds": ["uuid-a"], "nota": "Acuerdo en llamada del 28-12", "crearActualizacion": true, "version": 3 }
```

- Marca `estado='resuelto'`, `resolucion`, `resuelto_por`, `resuelto_en`.
- Si `crearActualizacion=true`, consolida la síntesis como corte canónico
  (`origen='propuesta_consolidada'` o `'manual'`).
- Audita.

**Mensaje de retorno**

`POST /api/v1/commitments/{id}/ia/mensaje-retorno`:

```json
{ "actualizacionId": "uuid-corte", "audiencia": "espacio_dialogo", "tono": "breve" }
```

Respuesta `200`:

```json
{
  "mensaje": "Hola. Les compartimos el avance del compromiso …: … Estado: en proceso. Fuente: Relatoría 20-12-2026. Próximo paso: … Quedamos atentos.",
  "fuentes": ["uuid-corte"],
  "modelo": "determinista",
  "generadoEn": "2026-12-28T…"
}
```

- Se redacta desde el corte aprobado (diff aprobado), no desde borradores.
- Lenguaje no burocrático, breve, con estado, avance, fuente y próximo paso.
- Se guarda en `compromiso_ia_propuestas` con `tipo='mensaje_retorno'`,
  `estado='borrador'`.
- La UI ofrece «Copiar» y «Enviar por correo» reutilizando
  `POST /api/v1/mensajes/correo` (correo institucional existente). No se envía solo.

### 4.9 Validaciones y códigos de error

| HTTP | `code` | Cuándo |
| ---: | --- | --- |
| 400 | `INVALID_BODY` | Cuerpo mal formado o campo obligatorio ausente. |
| 400 | `SIN_CAMBIOS` | `PATCH` legado sin diferencias (se conserva el contrato actual). |
| 400 | `MOTIVO_REQUERIDO` | Anulación sin motivo. |
| 400 | `INVALID_DATE_RANGE` | Rango de vencimiento invertido. |
| 401 | `NO_SESSION` | Cookie ausente o inválida. |
| 403 | _(sin `code`)_ o `SIN_PERMISO` | Rol sin permiso; la ruta de priorizado/reapertura usa `SIN_PERMISO`. |
| 404 | `NOT_FOUND` | Registro inexistente o fuera de clasificación. |
| 404 | `FORMULARIO_NO_DISPONIBLE` | Token inexistente, inactivo o expirado. |
| 404 | `CONFLICTO_NO_ENCONTRADO` | Conflicto inexistente. |
| 409 | `VERSION_CONFLICTO` | `version` no coincide con la actual. |
| 409 | `IDEMPOTENCY_CONFLICT` | Misma `idempotencyKey` con payload distinto. |
| 409 | `VINCULO_DUPLICADO` | Vínculo activo duplicado. |
| 409 | `PROPUESTA_YA_CONSOLIDADA` | Propuesta ya consolidada/rechazada. |
| 422 | `INVALID_INPUT` | Validación de dominio general. |
| 422 | `FUENTE_REQUERIDA` | Estado sustantivo sin fuente (o `con_evidencia` sin fuente). |
| 422 | `CADENCIA_INVALIDA` | `cadencia_meses` fuera de 1–10 o `cadencia_dias` fuera de 1–21. |
| 422 | `ESTADO_INVALIDO` | Código de estado de seguimiento inexistente. |
| 422 | `TRANSICION_INVALIDA` | Transición no permitida (p. ej. reapertura sin motivo/rol). |
| 422 | `CLIMA_INVALIDO` | `clima_social` fuera del catálogo. |
| 422 | `MADUREZ_INVALIDA` | `madurez_probatoria` fuera del catálogo. |
| 422 | `PROPUESTA_FUERA_DE_ALCANCE` | Compromiso fuera del alcance del token. |
| 422 | `VINCULO_INVALIDO` | Auto-vínculo o destino inválido. |
| 503 | `CONFIG` u otros | Base no disponible o capa sin inicializar. |

### 4.10 Permisos por endpoint

| Endpoint | `alta_direccion` | `direccion_oaipcs` | `sectorista` | `administrador` | `consulta_lectura` | `analista_cualitativo` / `curador_politica` / `auditor` | `servicio_agente` | Público token |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GET` listado/detalle | Sí (RLS) | Sí | Sí | Sí | Sí | Sí | Sí (solo lectura acotada) | No |
| `POST/PATCH` canónico | No | Sí | Sí | Sí | No | No (flujo nuevo) | No | No |
| `POST /actualizaciones` | No | Sí | Sí | Sí | No | No | No | No |
| Hitos `POST/PATCH/DELETE` | No | Sí | Sí | Sí | No | No | No | No |
| Vínculos `POST/DELETE` | No | Sí | Sí | Sí | No | No | No | No |
| Crear enlace externo | No | Sí | Sí | Sí | No | No | No | No |
| Consolidar propuesta | No | Sí | Sí | Sí | No | No | No | No |
| Resolver conflicto | No | Sí | Sí | Sí | No | No | No | No |
| Generar IA | No | Sí | Sí | Sí | No | `analista_cualitativo` sí | No | No |
| Aplicar IA | No | Sí | Sí | Sí | No | No | No | No |
| Mensaje de retorno | No | Sí | Sí | Sí | No | No | No | No |
| Tablero político | Sí | Sí | Sí (lectura) | Sí | No | No | No | No |
| Enviar propuesta pública | No | No | No | No | No | No | No | Sí (token) |

`direccion_oaipcs` no elimina (`puede_eliminar=false`); puede reabrir terminales,
consolidar, mediar y marcar priorizado. `sectorista` puede eliminar/restaurar.
`alta_direccion` es solo lectura. `consulta_lectura` es solo lectura y conserva la
capacidad de adjuntar archivos existente.

---

## 5 · Arquitectura UI

### 5.1 Navegación del shell

En `angular/src/app/layouts/shell/shell.component.ts`, grupo **SEGUIMIENTO**:

| Orden | Etiqueta | Ruta | Componente | Condición |
| ---: | --- | --- | --- | --- |
| 1 | Compromisos | `/compromisos` | `features/compromisos/compromisos.page` | — |
| 2 | Acciones sensibles | `/acciones-sensibles` | `features/seguimiento/acciones-sensibles.page` | — |
| 3 | Compromisos multisectoriales | `/compromisos-multisectoriales` | `features/seguimiento/multisectoriales.page` | — |
| 4 | Validación de compromisos | `/compromisos/validacion` | `features/compromisos/validacion.page` | — |

- Se conserva `exacto: true` en las rutas que lo tenían.
- No se añade un cuarto grupo; las tres vistas de clases viven en SEGUIMIENTO.
- El tablero político es una pestaña dentro de `/compromisos` (no un enlace nuevo),
  visible para `alta_direccion`, `direccion_oaipcs` y `administrador`.
- `app.routes.ts` añade las dos rutas nuevas y mantiene
  `/formulario-compromisos/:token`; se puede añadir el alias
  `/formulario-multisectorial/:token` que carga el mismo componente público.

### 5.2 Rutas y componentes

| Archivo | Tipo | Responsabilidad |
| --- | --- | --- |
| `features/seguimiento/seguimiento.mapeo.ts` | TS puro | Tipos y mapeos de `clase`, `estadoSeguimiento`, `climaSocial`, `madurezProbatoria`, `alertaActualizacion`, `diff`, `propuesta`, `conflicto`, `vinculo`, `iaPropuesta`. |
| `features/seguimiento/seguimiento.service.ts` | Servicio | Llamadas a los endpoints nuevos; usa `consulta`/`HttpClient` y `urlApi`. |
| `features/seguimiento/actualizacion-form.component.*` | Componente reutilizable | Formulario de actualización con campos por clase, fuente, cadencia, clima, madurez, hitos, vínculos, chat IA, diff, mediación y mensaje de retorno. |
| `features/seguimiento/diff-view.component.*` | Componente | Renderiza antes/después por campo y línea; citas y fragmentos. |
| `features/seguimiento/ia-chat.component.*` | Componente | Chat opcional: fuentes, instrucción, propuestas, aprobación por campo. |
| `features/seguimiento/mediacion-panel.component.*` | Componente | Preparador de mediación: discrepancias, intereses/restricciones por área, 2–3 preguntas, síntesis en diff. |
| `features/seguimiento/mensaje-retorno.component.*` | Componente | Redacta, copia y envía el mensaje de retorno. |
| `features/seguimiento/clima-social-selector.component.*` | Componente | Selector `alineado` / `tension_latente` / `cuestionado` + nota. |
| `features/seguimiento/madurez-probatoria.component.*` | Componente | Insignia/selector `verbal` / `borrador` / `con_evidencia`. |
| `features/seguimiento/alerta-actualizacion.component.*` | Componente | Insignia de cadencia y alerta de 21 días. |
| `features/seguimiento/vinculos-panel.component.*` | Componente | Lista, alta y baja de vínculos `deriva_de`/`vinculado_a`. |
| `features/seguimiento/hitos-panel.component.*` | Componente | Gestión de hitos y línea de tiempo de estados. |
| `features/seguimiento/tablero-politico.component.*` | Componente | Tablero político de compromisos y escalamientos. |
| `features/seguimiento/acciones-sensibles.page.*` | Página | Vista de acciones sensibles. |
| `features/seguimiento/multisectoriales.page.*` | Página | Vista de compromisos multisectoriales. |
| `features/compromisos/compromisos.page.*` | Página existente | Vista de compromisos; añade pestaña de tablero político y usa el formulario reutilizable. |
| `features/compromisos/compromiso-panel.component.*` | Componente existente | Se conserva; se integra el formulario reutilizable y los paneles nuevos. |
| `features/compromisos/formulario-publico.page.*` | Página existente | Se extiende para el modo público multisectorial. |
| `features/compromisos/compromiso.mapeo.ts` | TS puro | Se extiende con los campos nuevos; se actualizan sus specs. |
| `core/permisos/capacidades.service.ts` | Servicio | Nuevas capacidades de seguimiento. |

### 5.3 Componente reutilizable de actualización con IA

**Entradas**

- `clase`: `compromiso` | `accion_sensible` | `multisectorial`.
- `compromisoId`: UUID o código.
- `modo`: `interno` | `publico`.
- `camposPermitidos`: array opcional (modo público).
- `mostrarIa`: booleano (por defecto `true` en interno, `false` en público).
- `mostrarHitos`: booleano (`true` en acciones sensibles; opcional en compromisos).
- `mostrarVinculos`: booleano (`true` en interno para compromisos/acciones sensibles).
- `mostrarClima`: booleano (`true` por defecto).
- `mostrarMadurez`: booleano (`true` en acciones sensibles).
- `mostrarCadencia`: booleano (`true`).
- `soloLectura`: booleano (para `alta_direccion`).
- `onGuardado`: output con el compromiso/corte actualizado.

**Estructura visual**

1. **Cabecera**: código, clase, título, estado de seguimiento, insignia de alerta de
   cadencia/21 días, insignia de clima, insignia de madurez (si aplica).
2. **Datos básicos**:
   - Título (`titulo`).
   - Descripción inicial (`descripcion_inicial`): editable por el humano en alta y
     en edición (con permiso de escritura); la IA nunca la sobrescribe.
   - Descripción actual (`descripcion_actual`): textarea principal.
   - Acuerdo literal original (`accion_compromiso`): solo lectura, colapsable.
   - Selector de estado de 5 valores (`sin_informacion`, `en_proceso`, `incumplido`,
     `cumplido`, `desestimado`), con aviso de estado terminal y motivo de reapertura.
   - Fuente: `fuente_tipo` (relatoría, ayuda memoria, oficio, acta, otro),
     `fuente_actualizacion` (texto/URL) y `documento_fuente_id` (selector de
     documento). Si el estado es sustantivo y falta fuente, el botón Guardar se
     bloquea con mensaje `FUENTE_REQUERIDA`.
   - Cadencia: meses 1–10 (compromiso/multisectorial) o días 1–21 (acción sensible).
   - Clima social: selector + nota.
   - Madurez probatoria: selector (acción sensible; también en hitos).
   - Versión: oculta; se envía para concurrencia optimista.
3. **Hitos** (acción sensible; opcional en compromisos): lista, alta, edición de
   estado, responsable, unidad, madurez, fuente y línea de tiempo de historial. Sin
   fechas de hito (migración 103).
4. **Vínculos** (interno): lista de `deriva_de`/`vinculado_a`, alta y baja.
5. **Chat IA opcional**:
   - Paso 1: seleccionar fuentes (documentos del caso/compromiso o fragmentos de
     texto) y escribir una instrucción.
   - Paso 2: el asistente devuelve propuestas en **diff view** campo por campo, con
     citas/fragmentos y confianza.
   - Cada propuesta muestra la política de fuente:
     - Compromiso/multisectorial: «Requiere fuente verificable»; si falta, no se
       puede aplicar.
     - Acción sensible: «Sin respaldo documental (reporte verbal / borrador)» cuando
       corresponde.
   - El usuario aprueba/rechaza por campo o todos; «Aplicar aprobados» llama al
     endpoint de aplicación y luego al formulario canónico. La IA nunca escribe
     directamente.
   - El chat conserva el historial de mensajes de la sesión; no se guarda como
     conversación persistente salvo la auditoría en `compromiso_ia_propuestas`.
6. **Preparador de mediación** (cuando hay conflicto abierto):
   - Discrepancias por campo con versión de cada área, fuente y fecha.
   - Intereses y restricciones por área (editables).
   - 2–3 preguntas concretas para llamada corta o mesa técnica.
   - Síntesis propuesta en diff view; botones «Consolidar», «Resolver», «Descartar».
7. **Mensaje de retorno** (tras un corte aprobado):
   - Botón «Redactar mensaje de retorno».
   - Texto editable, no burocrático, con estado, avance, fuente y próximo paso.
   - Botones «Copiar» y «Enviar por correo» (reutiliza `POST /api/v1/mensajes/correo`).
8. **Guardar**:
   - En modo interno: `POST /api/v1/commitments/{id}/actualizaciones`.
   - En modo público: `POST /api/v1/formularios/compromisos/{token}` con
     `propuestas` (no actualiza el canónico).
   - Muestra `sinCambios: true` como «Sin cambios efectivos; no se actualizó la
     fecha» en lugar de error.
   - En conflicto de versión (`409 VERSION_CONFLICTO`), muestra el detalle actual y
     ofrece recargar.

### 5.4 Vista Compromisos (`/compromisos`)

- Reutiliza `compromisos.page` (lista, calendario, desglose, estadísticas,
  papelera, exportación).
- Añade filtros: `estadoSeguimiento`, `climaSocial`, `alertaActualizacion`,
  `cadencia`.
- Columnas/insignias nuevas: estado de seguimiento (5), clima, alerta de cadencia,
  última actualización, fuente (con «Legado sin fuente» si aplica).
- Panel de detalle: pestañas «Resumen», «Actualización» (formulario reutilizable
  mínimo), «Hitos» (existente), «Historial», «Vínculos», «IA», «Mensaje de retorno».
- **Tablero político** (pestaña visible para `alta_direccion`, `direccion_oaipcs`,
  `administrador`): compromisos priorizados, clima `cuestionado`/`tension_latente`,
  cadencia vencida, conflictos abiertos, acciones sensibles vinculadas
  (`deriva_de`), casos de riesgo alto. Solo lectura para `alta_direccion`.
- La actualización mínima muestra: título, descripción inicial, estado de 5 valores,
  fuente obligatoria, cadencia 1–10 meses, clima, última actualización y guardado
  idempotente.

### 5.5 Vista Acciones sensibles (`/acciones-sensibles`)

- Listado tipo inbox con filtros: estado de seguimiento, área, clima, madurez,
  alerta 21 días, priorizado, texto.
- Cada fila: código, título, área, estado, madurez, clima, última actualización,
  días sin movimiento, insignia de alerta 21 días, vínculos.
- Panel de detalle con pestañas:
  - **Actualización**: formulario reutilizable con hitos, madurez, clima, cadencia
    21 días, fuente opcional y política de fuente explícita.
  - **Hitos**: gestión completa y línea de tiempo de estados (historial).
  - **Historial**: cortes (`compromiso_actualizaciones`), cambios de hitos y eventos.
  - **IA**: chat opcional con propuestas en diff; insignia «Sin respaldo documental»
    cuando no hay evidencia.
  - **Vínculos**: `deriva_de`/`vinculado_a` con compromisos y multisectoriales.
  - **Mensaje de retorno**.
- La alerta de 21 días se calcula con `fecha_ultima_actualizacion_efectiva` (incluye
  movimiento de hitos).
- La madurez probatoria se muestra en el registro y en cada hito.

### 5.6 Vista Compromisos multisectoriales (`/compromisos-multisectoriales`)

- Listado agrupado por mesa/espacio (`core.mesas_dialogo`), con filtros por mesa,
  área, estado, clima, alerta, conflicto abierto.
- Panel de detalle con pestañas:
  - **Resumen**: título, descripción inicial/actual, estado, fuente, clima, cadencia,
    mesa de origen, áreas participantes.
  - **Propuestas**: bandeja de propuestas con área, timestamp, `corte_id`, `diff`,
    estado y conflicto. Botones «Consolidar» y «Rechazar» (OAIPCS).
  - **Conflictos**: preparador de mediación (discrepancias, intereses/restricciones,
    2–3 preguntas, síntesis en diff).
  - **Cortes**: historial de `compromiso_actualizaciones`.
  - **Enlace externo**: crear enlace, copiar URL, ver expiración/alcance/área,
    revocar (`activo=false`).
  - **Vínculos** y **Mensaje de retorno**.
- La UI de actualización interna usa el formulario reutilizable; la UI de las áreas
  es el formulario público (texto y textarea con información previa como referencia).
- El diff se muestra siempre antes de consolidar; la consolidación es explícita.

### 5.7 Formulario público multisectorial

- Se reutiliza `formulario-publico.page` en `/formulario-compromisos/:token` (y alias
  `/formulario-multisectorial/:token`).
- Al cargar, `GET /api/v1/formularios/compromisos/{token}` devuelve `clase`, `tipo`,
  `mesa`, `area`, `camposPermitidos` y los compromisos con su información previa.
- Si `tipo='multisectorial'`:
  - Renderiza el formulario reutilizable en `modo='publico'`, `mostrarIa=false`,
    `mostrarHitos=false`.
  - Muestra la información previa (descripción actual, estado, fuente, clima) como
    referencia de solo lectura.
  - Campos de texto/textarea para la propuesta; vista previa del diff antes de
    enviar.
  - Al enviar, `POST` crea `compromiso_propuestas` y devuelve el diff y el estado
    «Propuesta registrada; OAIPCS la revisará».
  - No muestra propuestas de otras áreas ni campos internos.
- Si `tipo='avance'`, se conserva el comportamiento actual (hitos y reportes).
- El formulario público no exige sesión; el token es la única credencial.

### 5.8 Reutilización de patrones existentes

- **`compromisos.page`**: se conserva la estructura de `consulta`, filtros por URL,
  tabla, calendario, desglose, estadísticas, exportación y papelera. Se añaden
  filtros/columnas y la pestaña de tablero político.
- **`compromiso-panel`**: se conserva la ficha, hitos, eventos, adjuntos, reportes y
  alta. Se integra el formulario reutilizable y los paneles nuevos; no se duplica la
  lógica de hitos.
- **`formulario-publico.page`**: se conserva el flujo de token y el envío de avances;
  se añade la rama multisectorial con el formulario reutilizable.
- **`extraccion-ia.component`**: se reutiliza el patrón de dos pasos (selección de
  fuentes → bandeja de revisión → aplicar) y el backend determinista
  `lib/db/repos/extraccion-propuestas.ts`. El nuevo `ia-chat.component` sigue la misma
  UX, añadiendo chat y política de fuente.
- **`clima-social`**: se reutiliza el vocabulario de clima social y la idea de
  reporte territorial, pero el campo `clima_social` del compromiso es un selector
  ligero distinto del reporte mensual; no se mezclan tablas ni endpoints.
- **`mesas`**: se reutiliza el selector de mesas/espacios y el enlace desde la ficha
  de mesa a sus compromisos multisectoriales.
- **`capacidades.service.ts`**: se añaden las capacidades nuevas y se mantiene la
  réplica de la matriz de roles de la base.

### 5.9 Los tres ajustes quirúrgicos de la evaluación

1. **Campo ligero «clima social / recepción territorial»**
   - `clima_social` (`alineado`, `tension_latente`, `cuestionado`) + nota.
   - Presente en compromisos y acciones sensibles (y en multisectoriales).
   - Se muestra en listado, detalle, diff, tablero político y mensaje de retorno.
   - Evita el falso positivo de «cumplido en papel»: un compromiso puede estar
     `cumplido` y `cuestionado` en territorio.

2. **Preparador de mediación**
   - El panel de conflicto no solo redacta una síntesis: lista por área qué interés
     o restricción defiende, muestra las discrepancias con fuente/fecha y propone
     2–3 preguntas concretas para una llamada corta o mesa técnica.
   - La síntesis se muestra en diff view y requiere validación humana.
   - Aplica a conflictos de compromisos multisectoriales y a cualquier propuesta
     contradictoria/tardía.

3. **Mensaje de retorno**
   - Salida opcional del mismo componente reutilizable.
   - Desde el diff/corte aprobado, redacta un mensaje breve en lenguaje no
     burocrático para devolver el avance al espacio de diálogo o a líderes.
   - Se puede copiar o enviar por correo institucional; no se envía solo.
   - Cierra el puente entre memoria interna y comunicación externa.

### 5.10 Alertas, madurez, clima y vínculos en la UI

- **Alerta de 21 días**: insignia visible en listado y detalle de acciones sensibles;
  se activa cuando `dias_sin_actualizacion >= cadencia_dias` (default 21). Para
  compromisos/multisectoriales, alerta por cadencia en meses (1–10).
- **Madurez probatoria**: insignia en registro y hitos; `verbal`/`borrador` muestran
  «Sin respaldo documental»; `con_evidencia` exige fuente.
- **Clima social**: selector y nota; filtro y columna; color/tono en tablero político.
- **Vínculos**: panel en detalle; enlace cruzado entre compromiso, acción sensible y
  multisectorial; no bloquea borrado ni crea relación 1:1 con casos.

---

## 6 · Núcleo interoperable vs. extensiones internas

| Capacidad | Núcleo interoperable (OGTI) | Extensión interna OAIPCS | Nota |
| --- | --- | --- | --- |
| `clase` y modelo de tres clases | Sí | — | Modelo canónico. |
| `estado_seguimiento` (5 estados) y espejo legado | Sí | — | Regla de negocio. |
| `compromiso_actualizaciones` (cortes inmutables) | Sí | — | Trazabilidad canónica. |
| `compromiso_vinculos` | Sí | — | Relación de dominio. |
| `clima_social` y `madurez_probatoria` | Sí | — | Campos de dominio. |
| `cadencia_meses` / `cadencia_dias` | Sí | — | Regla de seguimiento. |
| Hitos, historial y fuente | Sí | — | Trazabilidad. |
| API de listado/detalle/alta/edición/actualización | Sí | — | Contrato .NET. |
| Vista `analytics.vw_anexo_14` | Sí | — | Se preserva. |
| Vista de alertas de actualización | Sí (derivada) | — | Puede omitirse si no se entrega. |
| `compromiso_formularios` (extensiones) y enlaces externos | — | Sí | Flujo operativo interno. |
| `compromiso_propuestas`, `compromiso_conflictos` | — | Sí | Bandeja y mediación. |
| `compromiso_ia_propuestas`, chat IA, LLM | — | Sí | Opcional; feature flag. |
| Mensaje de retorno | — | Sí | Opcional; puede usar correo existente. |
| Alertas visuales de 21 días | — | Sí | Derivadas; no bloquean núcleo. |
| Tablero político, inbox, vistas operativas | — | Sí | UI interna. |
| Token público y seguridad asociada | — | Sí | No requerido por OGTI. |

**Feature flags** (en `core.feature_flags`, ya existente):

- `compromisos.tres_clases` (núcleo): activa el modelo y las vistas.
- `compromisos.flujo_interno` (extensión): activa enlaces externos, propuestas,
  conflictos, IA y mensaje de retorno.
- `compromisos.ia` (extensión): activa el chat IA y el hook LLM.
- `compromisos.alertas_21d` (extensión): activa la alerta visual de 21 días.

La API debe responder `503 CONFIG` o degradar con un mensaje claro si una extensión
está desactivada y la UI la solicita. El núcleo no depende de las tablas de la
extensión.

---

## 7 · Matriz de permisos

### 7.1 Capacidades

| Capacidad | `alta_direccion` | `direccion_oaipcs` | `sectorista` | `administrador` | `consulta_lectura` | `analista_cualitativo` | `curador_politica` | `auditor` | `servicio_agente` | `externo_publico` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ver compromisos/acciones/multisectoriales | Sí | Sí | Sí | Sí | Sí | Sí | Sí | Sí | Solo lectura acotada | No |
| Ver tablero político | Sí | Sí | Sí (lectura) | Sí | No | No | No | No | No | No |
| Crear/editar canónico | No | Sí | Sí | Sí | No | No | No | No | No | No |
| Actualizar con corte idempotente | No | Sí | Sí | Sí | No | No | No | No | No | No |
| Gestionar hitos | No | Sí | Sí | Sí | No | No | No | No | No | No |
| Gestionar vínculos | No | Sí | Sí | Sí | No | No | No | No | No | No |
| Crear enlace externo | No | Sí | Sí | Sí | No | No | No | No | No | No |
| Consolidar propuesta | No | Sí | Sí | Sí | No | No | No | No | No | No |
| Resolver conflicto / mediación | No | Sí | Sí | Sí | No | No | No | No | No | No |
| Generar propuesta IA | No | Sí | Sí | Sí | No | Sí | No | No | No | No |
| Aplicar propuesta IA | No | Sí | Sí | Sí | No | No | No | No | No | No |
| Redactar mensaje de retorno | No | Sí | Sí | Sí | No | No | No | No | No | No |
| Eliminar/restaurar | No | No | Sí | Sí | No | No | No | No | No | No |
| Reabrir estado terminal | No | Sí | No | Sí | No | No | No | No | No | No |
| Marcar priorizado | Sí (solo lectura) | Sí | No | Sí | No | No | No | No | No | No |
| Enviar propuesta pública | No | No | No | No | No | No | No | No | No | Sí (token) |

Notas:

- `alta_direccion` es solo lectura; la base ya le niega escritura
  (`puede_editar=false`).
- `direccion_oaipcs` edita pero no elimina (`puede_eliminar=false`); puede reabrir
  terminales y marcar priorizado.
- `sectorista` opera el inbox de acciones sensibles, consolida diff y resuelve
  conflictos; puede eliminar/restaurar.
- `administrador` acumula todos los códigos; gestiona catálogos y feature flags.
- `consulta_lectura` es solo lectura; conserva la capacidad de adjuntar archivos
  existente (`puedeAdjuntarCompromiso`).
- `analista_cualitativo` puede generar propuestas IA, pero no aplicarlas ni
  consolidar.
- `servicio_agente` es el rol de servicio de los endpoints públicos; no tiene UI
  interna. Se recomienda bloquearle el `UPDATE` de `core.compromisos` por RLS.
- `externo_publico` no tiene sesión; solo accede por token al formulario público.

### 7.2 Aplicación en backend

- `requireSession` en todas las rutas internas.
- `withSession({ usuarioId, rolCodigo })` para RLS.
- Comprobaciones explícitas de rol en rutas de escritura, reapertura, consolidación,
  mediación, IA y creación de enlaces.
- `puedeAnularRegistros` existente para papelera; `direccion_oaipcs` no elimina.
- RLS de clasificación y herencia en todas las tablas nuevas.
- La SPA replica la matriz en `capacidades.service.ts` solo para ocultar controles;
  la API siempre impone.

---

## 8 · Plan de implementación

### 8.1 Work packages

| WP | Nombre | Depende de | Archivos de propiedad | Entregable |
| --- | --- | --- | --- | --- |
| **WP1** | Base de datos y migración 114 | — | `migration/114_compromisos_tres_clases.sql` (nuevo), `migration/tests/test_114_compromisos_tres_clases.sql` (nuevo) | Esquema, catálogo, tablas, índices, RLS, grants, vistas, backfill, trigger, log de migración. |
| **WP2** | Backend núcleo: tres clases, estados, actualizaciones, hitos, vínculos | WP1 | `lib/db/repos/commitments.ts` (extender), `lib/db/repos/commitments-seguimiento.ts` (nuevo), `lib/db/repos/commitments-vinculos.ts` (nuevo), `lib/db/repos/commitments-hitos.ts` (nuevo), `app/api/v1/commitments/route.ts`, `app/api/v1/commitments/[id]/route.ts`, `app/api/v1/commitments/[id]/actualizaciones/route.ts` (nuevo), `app/api/v1/commitments/[id]/actualizaciones/[actualizacionId]/route.ts` (nuevo), `app/api/v1/commitments/[id]/hitos/route.ts`, `app/api/v1/commitments/[id]/hitos/[hitoId]/route.ts`, `app/api/v1/commitments/[id]/hitos/[hitoId]/historico/route.ts` (nuevo), `app/api/v1/commitments/[id]/vinculos/route.ts` (nuevo), `app/api/v1/commitments/[id]/vinculos/[vinculoId]/route.ts` (nuevo), `app/api/v1/commitments/resumen/route.ts`, `app/api/v1/commitments/estadisticas/route.ts` | API núcleo y lógica de estado/idempotencia. |
| **WP3** | Backend multisectorial, público, IA y conflictos | WP1, WP2 | `lib/db/repos/commitments-propuestas.ts` (nuevo), `lib/db/repos/commitments-conflictos.ts` (nuevo), `lib/db/repos/commitments-ia.ts` (nuevo), `lib/db/repos/commitments-formularios.ts` (extender), `lib/ia/proveedor.ts` (nuevo), `lib/ia/extraccion-actualizacion.ts` (nuevo), `lib/ia/mediacion.ts` (nuevo), `lib/ia/mensaje-retorno.ts` (nuevo), `lib/text/diff.ts` (nuevo), `app/api/v1/commitments/[id]/propuestas/**` (nuevo), `app/api/v1/commitments/[id]/conflictos/**` (nuevo), `app/api/v1/commitments/[id]/ia/**` (nuevo), `app/api/v1/commitments/formularios/route.ts`, `app/api/v1/formularios/compromisos/[token]/route.ts` | Propuestas, diff, conflictos, mediación, IA, mensaje de retorno y endpoints públicos. |
| **WP4** | Frontend compartido y shell | Contrato de WP2/WP3 (puede iniciar con tipos/mocks) | `angular/src/app/layouts/shell/shell.component.ts`, `angular/src/app/app.routes.ts`, `angular/src/app/core/permisos/capacidades.service.ts`, `angular/src/app/features/seguimiento/seguimiento.mapeo.ts`, `angular/src/app/features/seguimiento/seguimiento.service.ts`, `angular/src/app/features/seguimiento/actualizacion-form.component.*`, `diff-view.component.*`, `ia-chat.component.*`, `mediacion-panel.component.*`, `mensaje-retorno.component.*`, `clima-social-selector.component.*`, `madurez-probatoria.component.*`, `alerta-actualizacion.component.*`, `vinculos-panel.component.*`, `hitos-panel.component.*`, `tablero-politico.component.*` | Navegación, capacidades y componentes reutilizables. |
| **WP5** | Frontend tres vistas y formulario público | WP4, WP2/WP3 | `angular/src/app/features/compromisos/compromisos.page.*`, `compromiso-panel.component.*`, `compromiso.mapeo.ts`, `formulario-publico.page.*`, `angular/src/app/features/seguimiento/acciones-sensibles.page.*` (nuevo), `angular/src/app/features/seguimiento/multisectoriales.page.*` (nuevo), `angular/src/app/features/mesas/mesa-panel.component.*` (opcional) | Vistas de las tres clases, tablero político y modo público multisectorial. |
| **WP6** | Documentación, pruebas y validación | WP1–WP5 | `docs/07_frontend/mapa-sitio.md`, `docs/07_frontend/frontend.md`, `docs/07_frontend/angular/CONTRATO_API_SPA.md`, `README.md`, `package.json` (`test:lib`), `migration/tests/test_114_compromisos_tres_clases.sql`, specs nuevos | Documentación actualizada, pruebas y validación final. |

### 8.2 Secuencia y paralelización

1. **WP1** primero: sin esquema no se puede probar la API.
2. **WP2** y **WP3** pueden avanzar en paralelo después de WP1, con un contrato de
   funciones internas:
   - WP2 expone `aplicarActualizacionCanonica(client, ctx, compromisoId, payload, opciones)`
     y `getCommitmentById`.
   - WP3 consume esas funciones para consolidar propuestas y aplicar IA; no edita
     `lib/db/repos/commitments.ts`.
3. **WP4** puede empezar en paralelo con tipos y componentes puros (`seguimiento.mapeo.ts`,
   `diff-view`, `clima-social-selector`, `madurez-probatoria`, `alerta-actualizacion`)
   y completar la integración cuando WP2/WP3 publiquen los endpoints.
4. **WP5** depende de WP4 y de los endpoints de WP2/WP3.
5. **WP6** cierra documentación y validación.

### 8.3 Plan de pruebas y validación

**WP1**

- Aplicar la migración en una base de prueba (Docker local o rama Neon) y verificar:
  - 56 filas de `core.compromisos` conservadas; 53 activas; `clase='compromiso'`;
    `es_legado=true`; mapeo de estados correcto.
  - `caso_id` nullable; las 53 activas siguen con caso.
  - `analytics.vw_anexo_14_seguimiento_compromisos` devuelve las mismas columnas y
    filas de compromisos.
  - RLS: con `app.rol_codigo='alta_direccion'` lectura; con `'sectorista'` escritura;
    con `'consulta_lectura'` solo lectura; con `'servicio_agente'` no puede actualizar
    `core.compromisos`.
  - `compromiso_actualizaciones` rechaza `UPDATE`/`DELETE` por privilegios.
  - Trigger de estado sincroniza `estado_id` y `estado_seguimiento_id`.
  - Backfill de historial de hitos (118 filas) sin duplicados.
- Script `migration/tests/test_114_compromisos_tres_clases.sql` con aserciones
  (`DO $$ ... RAISE EXCEPTION`).

**WP2**

- Pruebas unitarias puras (`node --test` o Vitest):
  - Mapeo legado ↔ nuevo de estados.
  - Cálculo de estado desde hitos.
  - Matriz de transiciones y reapertura.
  - `hashContenido` y detección de no-op.
  - Cálculo de alerta por cadencia y 21 días.
  - Validación de fuente por clase y madurez.
- Pruebas manuales con `curl` contra la base de prueba:
  - `POST /actualizaciones` dos veces con el mismo payload: segunda responde
    `sinCambios: true`, no cambia `fechaUltimaActualizacion` ni crea corte.
  - Cambio de estado sustantivo sin fuente: `422 FUENTE_REQUERIDA`.
  - Acción sensible con `madurezProbatoria='verbal'` sin fuente: permitido.
  - `version` desactualizada: `409 VERSION_CONFLICTO`.
  - Hito: alta/cambio de estado escribe historial; `GET /historico` lo devuelve.
  - Vínculo duplicado: `409 VINCULO_DUPLICADO`.

**WP3**

- Pruebas unitarias:
  - `diffTexto` (líneas, palabras, Unicode, vacío, textos largos).
  - Detección de conflictos (contradicción, tardía, múltiple).
  - Mediación determinista: intereses/restricciones y 2–3 preguntas.
  - Mensaje de retorno determinista desde un corte.
  - Política de fuente por clase.
- Pruebas manuales:
  - Crear enlace multisectorial, abrir formulario público, enviar dos propuestas
    contradictorias de áreas distintas; verificar que el canónico no cambia y que se
    crea un conflicto.
  - Consolidar una propuesta; verificar corte, `version`, `fechaUltimaActualizacion`
    y auditoría.
  - `POST /ia/propuestas` no escribe canónico; `POST /ia/propuestas/{id}/aplicar`
    escribe con corte y auditoría.
  - `POST /ia/mensaje-retorno` devuelve mensaje y no envía correo.
  - Token expirado/inactivo: `404 FORMULARIO_NO_DISPONIBLE`.
  - Token fuera de alcance: `422 PROPUESTA_FUERA_DE_ALCANCE`.

**WP4/WP5**

- `npm --prefix angular run typecheck`.
- `npm --prefix angular run test:ci` (Vitest): specs de mapeos, diff, clima,
  madurez, alerta, formulario reutilizable y páginas.
- `npm --prefix angular run build`.
- Pruebas manuales en navegador:
  - Navegación SEGUIMIENTO con las tres vistas.
  - Compromisos: actualización mínima, fuente obligatoria, idempotencia, tablero
    político visible para Alta Dirección.
  - Acciones sensibles: hitos, historial, madurez, alerta 21 días, clima, vínculos.
  - Multisectoriales: enlace, formulario público, propuestas, diff, conflicto,
    preparador de mediación, consolidación.
  - Formulario público: información previa, propuesta, confirmación; sin acceso a
    datos internos.
  - Mensaje de retorno: redacción, copia y envío por correo (si configurado).

**WP6**

- `npm run typecheck` (raíz + Angular + specs).
- `npm run test` (Angular).
- `npm run test:lib` (raíz, con los specs nuevos añadidos al script).
- `npm run build` (si el entorno lo permite).
- Revisión de documentación: `README.md`, `mapa-sitio.md`, `frontend.md`,
  `CONTRATO_API_SPA.md`.

### 8.4 Criterios de aceptación

- Las 53 filas activas existentes se conservan y se ven en `/compromisos` con
  `clase='compromiso'`.
- Las tres vistas existen en SEGUIMIENTO y filtran por su clase.
- El estado de 5 valores se muestra y se guarda; el estado legado sigue funcionando.
- La actualización es idempotente: mismo payload no cambia fecha ni crea cortes.
- Todo estado sustantivo de compromiso/multisectorial exige fuente; la acción
  sensible permite fuente opcional con madurez probatoria visible.
- La alerta de 21 días aparece en acciones sensibles; la cadencia 1–10 meses en
  compromisos/multisectoriales.
- El clima social se registra y se muestra en ambas ramas.
- Los vínculos `deriva_de`/`vinculado_a` se crean y se ven en ambos extremos.
- El enlace multisectorial permite propuestas sin escribir el canónico; el diff y el
  conflicto son visibles; la consolidación es explícita y auditada.
- La IA nunca escribe directo; toda propuesta tiene diff, citas y política de fuente.
- El preparador de mediación lista intereses/restricciones por área y 2–3 preguntas.
- El mensaje de retorno se redacta desde el corte aprobado y se puede copiar/enviar.
- La matriz de permisos se cumple en API y RLS; Alta Dirección no escribe; áreas
  externas solo acceden por token.

---

## 9 · Riesgos y casos borde

### 9.1 Datos existentes y `caso_id`

- **Riesgo**: romper `analytics.vw_anexo_14` o consultas que asumen `caso_id NOT NULL`.
  **Mitigación**: `COMMITMENT_FROM` ya usa `left join`; la vista conserva columnas y
  añade filtro de clase; se prueba con las 53 filas activas.
- **Riesgo**: las 19 filas `Vigente_Vencido` pasan a `incumplido` sin fuente y violan
  la regla de fuente. **Mitigación**: `es_legado=true` las exime hasta la primera
  actualización; la UI muestra «Legado sin fuente».
- **Riesgo**: `titulo`/`descripcion_*` backfill con textos largos o vacíos.
  **Mitigación**: `coalesce(nullif(left(accion_compromiso,160),''), codigo_compromiso)`;
  `descripcion_*` usa `accion_compromiso` completo.
- **Riesgo**: códigos de compromiso para clases sin caso. **Mitigación**: prefijos
  `AS-YYYY_COMP###` y `${mesa.codigo}_COMP###`, que cumplen el `CHECK` existente.
- **Riesgo**: `unidad_responsable_id NOT NULL` en multisectorial. **Mitigación**:
  exigir área líder o usar la unidad OAIPCS por defecto; documentar.

### 9.2 RLS, permisos y rol público

- **Riesgo**: `servicio_agente` tiene `puede_editar=true` y podría actualizar
  `core.compromisos` si un endpoint público lo intenta. **Mitigación**: política
  restrictiva `r_sin_update_servicio` y revisión de código; a medio plazo, rol
  `avisa_publico`.
- **Riesgo**: tablas nuevas sin `r_herencia` permiten ver hijos de compromisos fuera
  de clasificación. **Mitigación**: `r_herencia` en todas las tablas hijas; probar con
  `clasificacion_max` 1, 2 y 3.
- **Riesgo**: `alta_direccion` intenta escribir. **Mitigación**: `puede_editar=false`
  en base y comprobación de rol en rutas nuevas.
- **Riesgo**: `direccion_oaipcs` intenta eliminar. **Mitigación**: `puede_eliminar=false`
  y `puedeAnularRegistros` existente.
- **Riesgo**: `consulta_lectura` intenta consolidar. **Mitigación**: comprobación de
  rol en rutas de consolidación/mediación/IA.

### 9.3 Seguridad del token público

- **Riesgo**: token en claro en base o logs. **Mitigación**: enlaces nuevos guardan
  `token_hash` SHA-256; el token se devuelve una vez; no se registra en logs; los 8
  enlaces existentes conservan su token para no romperlos.
- **Riesgo**: token filtrado o sin expiración. **Mitigación**: `expira_en` por
  defecto 30 días, `activo`, `usos_maximos`, revocación; validación en cada GET/POST.
- **Riesgo**: token de un área accede a compromisos de otra. **Mitigación**: el
  alcance se recalcula con `filtros`, `mesa_id` y `area_id`; cada `compromisoId` se
  valida contra el alcance; `422 PROPUESTA_FUERA_DE_ALCANCE`.
- **Riesgo**: enumeración de tokens o fuerza bruta. **Mitigación**: tokens de 32 bytes
  aleatorios (base64url), rate limiting en la ruta pública, respuesta 404 uniforme.
- **Riesgo**: XSS en textos propuestos. **Mitigación**: Angular escapa por defecto;
  no usar `innerHTML`; validar longitudes; el diff se renderiza como texto.
- **Riesgo**: el formulario público expone campos internos. **Mitigación**: DTO
  explícito en `getFormularioPublico`; no devolver `priorizado`, validación,
  auditoría, PII ni propuestas de otras áreas.
- **Riesgo**: CSRF en POST público. **Mitigación**: token bearer en URL, no cookie;
  `SameSite` no aplica; limitar origen si el despliegue lo permite; el token es la
  capacidad.

### 9.4 Idempotencia, actualizaciones parciales y concurrencia

- **Riesgo**: reenviar el mismo payload cambia `fecha_ultima_actualizacion` o crea
  cortes. **Mitigación**: comparación de campos efectivos + hash + trigger; prueba
  explícita de doble envío.
- **Riesgo**: distinguir campo omitido de `null` en `PATCH`. **Mitigación**: helper
  `has()` existente; `null` explícito limpia; omitido conserva; validar que no se
  limpie fuente en estado sustantivo.
- **Riesgo**: dos usuarios actualizan a la vez. **Mitigación**: `version` optimista,
  `SELECT ... FOR UPDATE`, `409 VERSION_CONFLICTO` con detalle actual.
- **Riesgo**: dos propuestas externas simultáneas. **Mitigación**: `corte_id` base,
  detección de conflicto, consolidación transaccional, `idempotency_key`.
- **Riesgo**: `idempotencyKey` repetida con payload distinto. **Mitigación**:
  `409 IDEMPOTENCY_CONFLICT`.
- **Riesgo**: hito actualizado dos veces con el mismo payload. **Mitigación**:
  comparar campos del hito; si no cambia, no tocar `actualizado_en` ni historial.
- **Riesgo**: `fecha_ultima_actualizacion` y `updated_at` se confunden. **Mitigación**:
  documentar que `updated_at` es auditoría general y `fecha_ultima_actualizacion` es
  la fecha efectiva de seguimiento; el trigger solo mueve la segunda con cambios
  efectivos.

### 9.5 Auditoría

- **Riesgo**: cambios canónicos sin rastro. **Mitigación**: `audit.cambios` en cada
  alta/edición/actualización/consolidación/rechazo/mediación/aplicación IA; cortes
  inmutables; historial de hitos; `compromiso_ia_propuestas`.
- **Riesgo**: PII en auditoría o en propuestas públicas. **Mitigación**: no incluir
  PII en DTOs públicos; `audit.cambios` guarda solo campos del compromiso; no
  descifrar PII en repos de escritura.
- **Riesgo**: borrado físico de cortes. **Mitigación**: sin `DELETE` en
  `compromiso_actualizaciones`; `ON DELETE CASCADE` solo si se borra el compromiso
  (poco frecuente; la baja normal es lógica).

### 9.6 IA, diff y mediación

- **Riesgo**: la IA sobrescribe el acuerdo original. **Mitigación**: `accion_compromiso`
  y `descripcion_inicial` no son campos de propuesta IA; solo `descripcion_actual` y
  campos específicos; aprobación humana obligatoria.
- **Riesgo**: alucinaciones o citas falsas. **Mitigación**: motor determinista por
  defecto; citas con documento/offset; confianza; política de fuente; el humano
  revisa; el LLM es opcional y auditado con modelo/versión.
- **Riesgo**: prompt injection desde documentos. **Mitigación**: tratar el texto como
  datos, no instrucciones; límites de longitud; no ejecutar herramientas desde el
  contenido; el LLM solo devuelve JSON validado.
- **Riesgo**: costo/latencia del LLM. **Mitigación**: feature flag; determinista
  primero; caché/auditoría; límites de fuentes.
- **Riesgo**: privacidad al enviar documentos a un LLM externo. **Mitigación**: no
  enviar PII; configuración explícita; opción de solo determinista; registrar modelo.
- **Riesgo**: diff confuso o incorrecto. **Mitigación**: función pura probada; diff
  por campo y línea; mostrar antes/después; permitir edición manual; no aplicar sin
  ver.
- **Riesgo**: el preparador de mediación parece una decisión automática. **Mitigación**:
  etiquetarlo como preparación; intereses/restricciones editables; preguntas para
  llamada; síntesis en diff; validación humana.
- **Riesgo**: el mensaje de retorno promete más de lo aprobado. **Mitigación**:
  redactar solo desde el corte aprobado; mostrar fuentes; editable; no enviar solo.

### 9.7 Hitos e historial

- **Riesgo**: la restricción única `(hito_id, fecha_corte)` impide varios cambios el
  mismo día. **Mitigación**: eliminarla y usar `registrado_en` + `id`; índice por
  `(hito_id, registrado_en DESC)`.
- **Riesgo**: hitos existentes sin historial. **Mitigación**: backfill de una fila
  inicial por hito (118) si no existe.
- **Riesgo**: el trigger `trg_recalcular_estado_compromiso` pisa el estado manual.
  **Mitigación**: conservar la regla `aplicarHitos`; el trigger sincroniza el estado
  de 5 valores; documentar que los hitos mandan cuando existen.
- **Riesgo**: hitos de acciones sensibles sin madurez. **Mitigación**: default
  `verbal`; UI muestra la insignia; `con_evidencia` exige fuente.

### 9.8 Brechas de la evaluación

- **Clima social**: el campo es ligero y no reemplaza un análisis relacional,
  simbólico o territorial completo. Se documenta como señal, no como diagnóstico.
- **Mediación**: el preparador no resuelve el conflicto por sí solo; ordena
  intereses/restricciones y preguntas para una llamada o mesa técnica. No sustituye
  la decisión política.
- **Mensaje de retorno**: es un borrador editable; no garantiza que el espacio de
  diálogo lo reciba o lo acepte. Se apoya en el correo institucional existente.
- **Dimensión territorial**: `clima_social` y la nota son el mínimo; si se requiere
  más, se puede enlazar a reportes de clima social existentes sin cambiar el modelo.

### 9.9 Preguntas abiertas

1. ¿`incumplido` debe ser terminal en algún flujo? La propuesta lo deja abierto para
   permitir reprogramación.
2. ¿Las 15 filas `Vigente_Pendiente` deben mapearse a `sin_informacion` o a
   `en_proceso`? La propuesta elige `sin_informacion` por honestidad (no hay corte).
3. ¿El compromiso multisectorial exige `mesa_id` siempre? La propuesta dice sí; si
   existe un espacio que no está en `core.mesas_dialogo`, habría que ampliar el
   catálogo.
4. ¿La acción sensible exige `unidad_responsable_id`? La propuesta dice sí; si se
   quiere permitir acciones transversales sin área, habría que relajar el `NOT NULL`
   existente.
5. ¿El clima social debe poder registrarse por hito? La propuesta lo deja a nivel de
   registro; se puede añadir a hitos si la operación lo pide.
6. ¿Se crea un rol de base `avisa_publico` o se mantiene `servicio_agente` con
   restrictiva? La propuesta recomienda la restrictiva ahora y el rol dedicado a medio
   plazo.
7. ¿El LLM externo se habilita en producción? La propuesta lo deja detrás de feature
   flag y con determinista por defecto.

---

## Anexo A · Mapeo de estados legados

| `cat_estados_compromiso` | `cat_estados_seguimiento` | Terminal nuevo | Filas activas |
| --- | --- | --- | ---: |
| `Vigente_Pendiente` (1) | `sin_informacion` (1) | No | 15 |
| `Vigente_Vencido` (2) | `incumplido` (3) | No | 19 |
| `Cumplido` (3) | `cumplido` (4) | Sí | 18 |
| `Desestimado` (4) | `desestimado` (5) | Sí | 1 |

## Anexo B · Códigos de error nuevos

| Código | HTTP | Significado |
| --- | ---: | --- |
| `FUENTE_REQUERIDA` | 422 | Estado sustantivo sin fuente verificable, o `con_evidencia` sin fuente. |
| `CADENCIA_INVALIDA` | 422 | Cadencia fuera de rango (1–10 meses o 1–21 días). |
| `ESTADO_INVALIDO` | 422 | Estado de seguimiento inexistente. |
| `TRANSICION_INVALIDA` | 422 | Transición no permitida o reapertura sin motivo/rol. |
| `CLIMA_INVALIDO` | 422 | Clima social fuera del catálogo. |
| `MADUREZ_INVALIDA` | 422 | Madurez probatoria fuera del catálogo. |
| `VERSION_CONFLICTO` | 409 | `version` desactualizada. |
| `IDEMPOTENCY_CONFLICT` | 409 | Misma clave de idempotencia con payload distinto. |
| `VINCULO_DUPLICADO` | 409 | Vínculo activo duplicado. |
| `VINCULO_INVALIDO` | 422 | Auto-vínculo o destino inválido. |
| `PROPUESTA_YA_CONSOLIDADA` | 409 | Propuesta ya consolidada o rechazada. |
| `PROPUESTA_FUERA_DE_ALCANCE` | 422 | Compromiso fuera del alcance del token. |
| `CONFLICTO_NO_ENCONTRADO` | 404 | Conflicto inexistente. |
