# Herramienta de división / reclasificación de compromisos

> Estado: **DISEÑO + DRY-RUN + APLICACIÓN implementados**. La aplicación
> transaccional se ejecutó en Neon el 2026-12-28 (ver §10).
>
> Fecha de verificación de datos: 2026-12-28.
> Scripts: `scripts/division_compromisos/dry_run.ts` (read-only),
> `scripts/division_compromisos/apply.ts` (simulación por defecto; `--apply`
> escribe; `--rollback` revierte) y `scripts/division_compromisos/reglas.ts`
> (lógica compartida). Solo `pg`.
> Ontología de referencia: `docs/02_arquitectura/COMPROMISOS_TRES_CLASES.md`.
> Reglas de negocio: `lib/db/repos/commitments-reglas.ts` y
> `lib/db/repos/commitments-extensiones-reglas.ts`.

---

## 0 · Resumen ejecutivo

`core.compromisos` es el supertipo de tres clases discriminadas por la columna
`clase` (`compromiso`, `accion_sensible`, `multisectorial`, migración 114). Hoy
**las 56 filas existentes tienen `clase='compromiso'`** (default del backfill 114).
Esta herramienta permite **dividir/reclasificar** esas filas hacia la clase que
les corresponde según la ontología, **advirtiendo ANTES de ejecutar** sobre los
datos asociados que pueden perderse o quedar inconsistentes.

Principio rector: **la reclasificación es un `UPDATE` del discriminador `clase`
(más conversiones de campos obligatorios por clase), nunca un `DELETE`**. Las
filas hijas (hitos, cortes, propuestas, formularios, demandas, vínculos,
extensiones 115) conservan su FK a `core.compromisos.id`; el riesgo no es de
borrado físico sino de **inconsistencia semántica, de política de fuente y de
visibilidad en la UI**. La herramienta surfacea ese riesgo por fila y en agregado
antes de tocar nada.

Flujo: **dry-run (read-only) → reporte de advertencias → confirmación explícita
→ respaldo JSON → aplicación transaccional con auditoría → rollback documentado**.

---

## 1 · Estado real verificado en Neon (2026-12-28)

Todos los números de esta sección salen de consultas reales (`SELECT`) contra
`NEON_OWNER_URL` con `app.rol_codigo='administrador'`. No son estimaciones.

> Nota: esta sección describe el estado **previo** a la aplicación del
> 2026-12-28. Tras aplicar la reclasificación, la distribución es 20
> `compromiso` / 36 `accion_sensible` / 0 `multisectorial` (ver §10).

### 1.1 Discriminador y constraints

Check constraint real de `clase` (`pg_get_constraintdef`):

```sql
CHECK (clase IN ('compromiso', 'accion_sensible', 'multisectorial'))
```

Constraints condicionados por clase que **bloquean** una reclasificación si no se
satisfacen (verificados en `pg_constraint`):

| Constraint | Definición | Efecto al reclasificar |
| --- | --- | --- |
| `chk_compromisos_caso_por_clase` | `clase <> 'compromiso' OR caso_id IS NOT NULL` | `compromiso` exige caso. |
| `chk_compromisos_mesa_multisectorial` | `clase <> 'multisectorial' OR mesa_id IS NOT NULL` | `multisectorial` exige mesa. |
| `chk_compromisos_cadencia_por_clase` | `(clase <> 'compromiso' OR cadencia_meses IS NOT NULL) AND (clase <> 'accion_sensible' OR cadencia_dias IS NOT NULL)` | `compromiso`/`multisectorial` exigen `cadencia_meses`; `accion_sensible` exige `cadencia_dias`. |
| `chk_compromisos_cadencia_meses` | `cadencia_meses IS NULL OR BETWEEN 1 AND 10` | Rango meses. |
| `chk_compromisos_cadencia_dias` | `cadencia_dias IS NULL OR BETWEEN 1 AND 21` | Rango días. |
| `chk_compromisos_madurez_probatoria` | `verbal / borrador / con_evidencia` o null | Madurez. |
| `chk_compromisos_fuente_tipo` | `relatoria / ayuda_memoria / oficio / acta / otro` o null | Tipo de fuente. |

### 1.2 Las 56 filas

| Señal | Valor real | Filas |
| --- | --- | ---: |
| `clase` | `compromiso` | 56 |
| `es_legado` | `true` | 56 |
| Activas / anuladas | `anulado_en IS NULL` / no nulo | 53 / 3 |
| `unidad_responsable_id` | **OAIPCS** (todas) | 56 |
| `caso_id` | presente | 56 |
| `mesa_id` | **NULL** (todas) | 56 |
| `cadencia_meses` | `1` | 56 |
| `cadencia_dias` | **NULL** (todas) | 56 |
| `fuente_tipo` | NULL | 56 |
| Fuente verificable (`fuente_actualizacion` o `documento_fuente_id`) | **ninguna** | 0 de 56 |
| `madurez_probatoria` | NULL | 56 |
| `formal_verbal` | NULL | 56 |
| `asumido_ministro` | `false` | 56 |
| `tipo_compromiso` | `Actividad` | 56 |
| `priorizado` | `true` / `false` | 12 / 44 |
| `estado_seguimiento` | `incumplido` 19, `sin_informacion` 18, `cumplido` 18, `desestimado` 1 | 56 |

**Consecuencia estructural inmediata:** cualquier movimiento a `accion_sensible`
exige fijar `cadencia_dias` (hoy NULL → violaría `chk_compromisos_cadencia_por_clase`);
cualquier movimiento a `multisectorial` exige asignar `mesa_id` (hoy NULL →
violaría `chk_compromisos_mesa_multisectorial`). Permanecer en `compromiso` no
tiene bloqueo estructural (caso y cadencia_meses ya presentes).

### 1.3 Datos asociados (conteos reales)

| Tabla | Filas | Nota |
| --- | ---: | --- |
| `core.hitos_compromiso` | 118 | 4 anulados; 114 activos. |
| `core.hitos_compromiso_estado_historico` | 118 | 1 por hito (semilla 114). |
| `core.compromiso_demandas` | 18 | en 10 compromisos; todas `es_principal=true`. |
| `core.compromiso_formularios` | 9 | todos `clase='compromiso'`, `tipo='avance'`, `modo='completo'`, `permite_propuestas=false`. |
| `core.compromiso_actualizaciones` (cortes) | 0 | |
| `core.compromiso_propuestas` | 0 | |
| `core.compromiso_conflictos` | 0 | |
| `core.compromiso_vinculos` | 0 | |
| `core.compromiso_ia_propuestas` | 0 | |
| `core.compromiso_avance_reportes` | 0 | |
| `core.compromiso_distritos` / `_colaboradores` / `_pip` / `_evento` | 0 | |
| 9 tablas de extensión 115 (escalamientos, sesiones_mediacion, sesion_posiciones, sesion_acuerdos, sesion_consentimientos, devoluciones, sensemaking, percepciones, actor_vinculo) | 0 | |
| `core.mesas_dialogo` | 21 | ningún `caso_id` de compromiso coincide con su caso espejo. |

Hitos por compromiso: **50 con ≥1 hito activo, 9 con 0 hitos activos** (de los
cuales 6 no tienen ningún hito y 3 tienen solo hitos anulados). Distribución de
hitos activos: 0→9, 1→21, 2→6, 3→12, 4→7, 5→3, 6→1.

Formularios y su enlace a compromisos (vía `filtros` jsonb):

- 4 formularios **pinchan ids explícitos** (`filtros.compromiso` singular o
  `filtros.compromisos` array), cubriendo **3 compromisos**:
  - `CS-2017-0001_COMP001` (`f5a79712…`) — referenciado por **2** formularios.
  - `CS-2012-0001_COMP001` (`d8515ed8…`) — 1 formulario.
  - `CS-2022-0002_COMP003` (`278d886c…`) — 1 formulario.
- 5 formularios filtran por `clase`/`unidad`/`estado` (filtros `{}`, `{unidad:DDF}`,
  `{unidad:DCI}`, `{estado:Cumplido,unidad:OAIPCS}`) **sin pinchar un id**: incluyen
  filas por pertenecer a `clase='compromiso'`.

### 1.4 Limitaciones honestas de los datos para clasificar

- **No hay señal estructural de área ejecutora**: las 56 filas son de OAIPCS
  (oficina articuladora), no de un área operativa. La señal "área responsable"
  de la ontología se apoya aquí en **menciones textuales** de áreas ejecutoras
  (DIREPRO, IMARPE, SANIPES, FONDES, FONDEPES, DICAPI, MTC, OGA, PNDP…) como
  *proxy*, con confianza limitada.
- **No hay señal estructural multisectorial**: 0 `mesa_id`, 0 coincidencias de
  caso espejo. La heurística **no propone multisectorial automáticamente**;
  requiere asignación manual de mesa.
- **0 fuente verificable y `es_legado=true` en las 56**: la política de fuente
  está hoy exenta; el riesgo es **latente** (se activa en la primera actualización
  efectiva que ponga `es_legado=false`).

---

## 2 · Reglas de clasificación propuestas

La herramienta calcula un **puntaje por clase** con señales ponderadas y
transparentes, propone la clase de mayor puntaje (empate → clase actual, criterio
conservador) y asigna un **nivel de confianza**. Todo es **override manual por
fila**: el usuario puede fijar la clase destino independientemente del puntaje.

### 2.1 Señales y pesos (implementadas en `dry_run.ts`)

Texto normalizado (minúsculas, sin tildes) sobre `titulo + accion_compromiso +
descripcion_actual`.

**`compromiso` (promesa política de Alta Dirección):**

| Señal | Peso |
| --- | ---: |
| Frase política/promesa: `participar activamente`, `reuniones convocadas`, `suscripcion de contrato`, `ratificacion`, `resolucion directoral`, `cuotas del recurso`, `compromiso de fortalecer`, `pronunciamiento`, `consolidacion de aportes`, `comentarios a la rm` | +3 c/u |
| `socializacion`, `lineamientos`, `programa compras`, `myperu`, `aprobacion o desaprobacion` | +2 c/u |
| `parque industrial` | +1 |
| `demandas > 0` (origen ciudadano) | +2 |
| `caso_id` presente | +1 |
| `cadencia_meses` presente | +1 |
| `priorizado` | +1 |
| `asumido_ministro` | +2 |
| `formal_verbal='formal'` | +1 |
| Fuente verificable | +1 |

**`accion_sensible` (destrabe operativo de área, trazabilidad por hitos):**

| Señal | Peso |
| --- | ---: |
| Frase operativa fuerte: `ejecutar la obra`, `ejecucion del proyecto`, `construccion`, `culminacion`, `expediente tecnico`, `gestionar`, `desocupar`, `reapertura`, `fiscalizacion`, `operativos`, `control de desembarque`, `registro obligatorio`, `asistencia tecnica`, `ioarr`, `emisor submarino`, `media tension` | +2 c/u |
| Verbo operativo débil: `ejecutar`, `mejoramiento`, `rehabilitacion`, `habilitacion`, `elaboracion`, `monitoreo`, `muelle`, `desembarcadero`, `dpa` | +1 c/u |
| Área ejecutora en texto (DIREPRO/IMARPE/SANIPES/FONDES/FONDEPES/DICAPI/MTC/OGA/PNDP/DIGENIPAA…) o patrón de delegación (`debe`, `remitira`, `dara asistencia`, `realizan acciones`, `respuesta de`) | +2 |
| `hitos > 0` | +2 |
| `hitos >= 3` (trazabilidad rica) | +1 |
| `cadencia_dias` presente | +1 |
| `madurez_probatoria` presente | +1 |
| `unidad_responsable != OAIPCS` (área real) | +2 |
| Sin documento formal (señal débil compartida) | +1 |

**`multisectorial` (origen en espacio de diálogo, multi-área):**

| Señal | Peso |
| --- | ---: |
| `mesa_id` presente | +3 |
| `caso_id` = caso espejo de una mesa | +3 |
| Frase multi-área/diálogo: `mesa de trabajo`, `mesa de dialogo`, `espacio de dialogo`, `comision multisectorial`, `grupo de trabajo multisectorial`, `intergubernamental`, `de manera conjunta`, `conjunta con`, `varias areas` | +2 c/u |
| `propuestas > 0` o `conflictos > 0` | +1 |

### 2.2 Niveles de confianza

Sea `top` el puntaje de la clase propuesta y `margen = top − segundo`:

| Confianza | Condición |
| --- | --- |
| **alta** | `margen >= 3` y `top >= 5` |
| **media** | `margen >= 1` y `top >= 3` |
| **baja** | resto (ambiguo; requiere revisión manual) |

Empate en `top` → se conserva la clase actual. Las filas `baja` se marcan para
revisión humana obligatoria antes de aplicar.

### 2.3 Override manual y viabilidad

- El usuario puede fijar `clase_destino` por fila (o por lote) ignorando el puntaje.
- Cada propuesta se etiqueta con:
  - **`requiere_conversion`**: la clase destino exige un campo hoy NULL que la
    aplicación puede fijar con un default seguro (`accion_sensible` →
    `cadencia_dias=21`; `compromiso`/`multisectorial` → `cadencia_meses=1`). El
    `UPDATE` **fallaría** sin esta conversión.
  - **`bloqueada`**: la clase destino exige un dato que **no** se puede inventar
    (`multisectorial` sin `mesa_id`). Se excluye del lote hasta asignación manual
    de mesa, o se bloquea el lote completo.
- La herramienta **nunca** inventa `mesa_id`, `caso_id` ni fuentes. Esos datos
  son responsabilidad del humano.

---

## 3 · Matriz de pérdida / riesgo de datos por transición

Leyenda de mitigación: **ADVERTIR** (reportar, no tocar), **BLOQUEAR** (impedir
hasta resolver), **CONVERTIR** (transformar campo con default seguro),
**RESPALDAR** (incluir en JSON previo). Ninguna transición borra filas hijas: la
FK a `core.compromisos.id` se conserva (las cascadas son solo `ON DELETE`).

### 3.1 `compromiso → accion_sensible` (relevante hoy: 36 propuestas)

| Dato asociado | Riesgo | Mitigación |
| --- | --- | --- |
| `cadencia_dias` (NULL hoy) | **CHECK violation**: `chk_compromisos_cadencia_por_clase` exige NOT NULL. | CONVERTIR: fijar `cadencia_dias=21`. ADVERTIR por fila (`CHK_CADENCIA_DIAS`). |
| `cadencia_meses=1` | Queda un valor de meses semánticamente ajeno a la clase diaria. | ADVERTIR; opcional poner `cadencia_meses=NULL` (permitido por el CHECK). |
| Hitos + historial (118/118) | Se **ganan** como núcleo de la vista. Sin hitos (9 filas) la vista queda vacía de su razón de ser. | ADVERTIR `ACCION_SIN_HITOS` si 0 hitos activos. RESPALDAR hitos+historial. |
| Fuente / `es_legado` | Fuente pasa a opcional; `madurez_probatoria` debe fijarse (default `verbal`). `con_evidencia` sin fuente → 422. | CONVERTIR madurez=`verbal`. BLOQUEAR si `con_evidencia` sin fuente. |
| Demandas (18 en 10 compromisos) | Origen ciudadano es semántica de compromiso político; una acción operativa no debería arrastrar demandas como origen. | ADVERTIR `DEMANDAS_EN_ACCION` (4 filas propuestas con demandas). Revisar vínculo; no borrar. |
| Formularios (9, clase=compromiso) | Los 5 que filtran por clase dejan de incluir la fila; los que pinchan su id quedan con clase desalineada. | ADVERTIR `FORMULARIO_CLASE_EXCLUYE` / `FORMULARIO_REF_DESALINEADA`. Evaluar actualizar `filtros`/`clase` del formulario. |
| Cortes/propuestas/conflictos/vínculos/ext115 | 0 filas hoy; sin riesgo actual. | RESPALDAR por diseño; ADVERTIR si aparecen. |

### 3.2 `compromiso → multisectorial` (relevante hoy: 0 propuestas automáticas)

| Dato asociado | Riesgo | Mitigación |
| --- | --- | --- |
| `mesa_id` (NULL hoy) | **CHECK violation**: `chk_compromisos_mesa_multisectorial` exige NOT NULL. Sin mesa, huérfano de su espacio de diálogo. | **BLOQUEAR** hasta asignación manual de `mesa_origen_id`. No inventar. |
| `cadencia_meses=1` | Ya presente; sin bloqueo. | — |
| Hitos + historial | Opcionales en multisectorial; la UI se basa en texto. Pierden foco (no se borran). | ADVERTIR `HITOS_FUERA_DE_FOCO`. RESPALDAR. |
| Fuente en estado sustantivo | Multisectorial exige fuente en estado sustantivo (igual que compromiso). 0 fuente hoy, exento por `es_legado`. | ADVERTIR latente `FUENTE_SUSTANTIVA_LATENTE`. |
| Propuestas/conflictos | Se **ganan** como flujo propio (enlace externo, diff, consolidación OAIPCS). 0 hoy. | RESPALDAR; habilitar formularios `permite_propuestas`. |
| Formularios | Deben pasar a `clase='multisectorial'`, `mesa_id`, `permite_propuestas=true`. | CONVERTIR formulario; ADVERTIR desalineación. |
| Demandas | Origen ciudadano puede coexistir, pero el origen pasa a ser la mesa. | ADVERTIR; revisar `caso_id` (opcional, heredable de la mesa). |

### 3.3 `accion_sensible → compromiso` (futura; 0 filas hoy en accion_sensible)

| Dato asociado | Riesgo | Mitigación |
| --- | --- | --- |
| `caso_id` | Compromiso exige caso NOT NULL; una acción sensible puede no tenerlo. | BLOQUEAR si `caso_id` NULL; asignar caso manual. |
| `cadencia_meses` | Exige NOT NULL 1–10; la acción usa días. | CONVERTIR `cadencia_meses=1`; ADVERTIR. |
| Fuente en estado sustantivo | Compromiso exige fuente verificable; la acción podía ser verbal/sin fuente. | BLOQUEAR/ADVERTIR `FUENTE_SUSTANTIVA_LATENTE`; exigir fuente antes de estado sustantivo. |
| Hitos + historial | Se conservan (compromiso también tiene hitos) pero dejan de ser el núcleo de la UI. | ADVERTIR `HITOS_FUERA_DE_FOCO`. RESPALDAR. |
| `madurez_probatoria` | Campo propio de acción; en compromiso queda como dato residual. | ADVERTIR; opcional limpiar. |

### 3.4 `accion_sensible → multisectorial` (futura)

| Dato asociado | Riesgo | Mitigación |
| --- | --- | --- |
| `mesa_id` | Exige NOT NULL. | BLOQUEAR hasta asignar mesa. |
| `cadencia_meses` | Exige NOT NULL; convertir desde días. | CONVERTIR `cadencia_meses=1`. |
| Hitos | Opcionales; pierden foco. | ADVERTIR. RESPALDAR. |
| Fuente sustantiva | Pasa a obligatoria. | ADVERTIR/BLOQUEAR según `es_legado`. |

### 3.5 `multisectorial → compromiso` (futura)

| Dato asociado | Riesgo | Mitigación |
| --- | --- | --- |
| `caso_id` | Exige NOT NULL (puede heredarse de la mesa). | BLOQUEAR si NULL; asignar/derivar caso. |
| Propuestas/conflictos/cortes | Flujo multisectorial (diff, consolidación) queda **huérfano** de su espacio; los cortes con fuente de propuesta pueden violar la política de compromiso. | ADVERTIR `PROPUESTAS_HUERFANAS` / `CORTES_FUENTE_INVALIDA`. RESPALDAR; no reescribir cortes inmutables. |
| Formularios/enlaces | Enlaces externos por área quedan sin clase correspondiente. | ADVERTIR `FORMULARIO_REF_DESALINEADA`; desactivar o reconvertir formularios. |
| `mesa_id` | Queda como dato residual (compromiso no lo usa). | ADVERTIR; opcional conservar como contexto. |
| Hitos | Conservados; pierden foco. | ADVERTIR. |

### 3.6 `multisectorial → accion_sensible` (futura)

| Dato asociado | Riesgo | Mitigación |
| --- | --- | --- |
| `cadencia_dias` | Exige NOT NULL 1–21; convertir desde meses. | CONVERTIR `cadencia_dias=21`. |
| Propuestas/conflictos | Huérfanos del espacio de diálogo. | ADVERTIR `PROPUESTAS_HUERFANAS`. RESPALDAR. |
| Hitos | Se ganan como núcleo; si 0, vista vacía. | ADVERTIR `ACCION_SIN_HITOS`. |
| Fuente | Pasa a opcional; fijar madurez. | CONVERTIR madurez=`verbal`. |
| `mesa_id` | Residual. | ADVERTIR. |

### 3.7 Riesgos transversales (toda transición)

- **Cortes inmutables** (`compromiso_actualizaciones`): nunca se reescriben. Si un
  corte tiene estado sustantivo sin fuente y la nueva clase lo exige, se
  **advierte** la inconsistencia histórica; no se "arregla" el corte.
- **Extensiones 115** (14 columnas + 9 tablas): semántica por clase
  (escalamientos/sesiones/sensemaking/devoluciones/percepciones/actor_vinculo).
  No se borran; pueden quedar huérfanas de significado. RESPALDAR antes.
- **Documentos fuente** (`documento_fuente_id`): FK `ON DELETE SET NULL`; la
  reclasificación no los toca. 0 hoy.
- **Papelera** (3 filas anuladas): reclasificar no restaura. Confirmar inclusión
  explícita (`FILA_ANULADA`).
- **`es_legado`**: debe **preservarse** en la reclasificación. Ponerlo en `false`
  activaría la exigencia de fuente en estados sustantivos sin fuente (0 de 56
  tienen fuente). La aplicación no debe resetear `es_legado`.

---

## 4 · Flujo de la herramienta

```mermaid
graph TD
    A[1. Dry-run READ-ONLY] --> B[2. Reporte de advertencias por fila + agregado]
    B --> C{3. Confirmacion explicita del usuario}
    C -- no --> Z[Fin: sin cambios]
    C -- si --> D[4. Respaldo JSON de filas afectadas + asociadas]
    D --> E[5. Aplicacion transaccional con auditoria]
    E --> F{Exito?}
    F -- si --> G[Commit + registro de auditoria]
    F -- no --> H[Rollback automatico]
    G --> I[6. Rollback documentado disponible via respaldo]
    H --> I
```

### 4.1 Dry-run (implementado)

`scripts/division_compromisos/dry_run.ts`: conecta a Neon, fija
`app.rol_codigo='administrador'`, envuelve la sesión en `BEGIN … ROLLBACK`
(snapshot consistente, **cero escrituras**), verifica el check constraint de
`clase`, carga las 56 filas con sus conteos asociados reales, puntúa, propone
clase + confianza + motivos, genera advertencias por fila y resumen agregado.
Emite consola humana + JSON (`reporte_dry_run.json`).

### 4.2 Reporte de advertencias

Por fila y agregado (contrato en §5). Severidades: `bloqueo` (el `UPDATE`
fallaría o el dato no se puede inventar), `advertencia` (inconsistencia
semántica/latente), `info` (contexto).

### 4.3 Confirmación explícita

El usuario revisa el reporte y confirma **por lote o por fila**, resolviendo:
- filas `bloqueada` (asignar mesa o excluir),
- filas `requiere_conversion` (aceptar default de cadencia),
- filas `baja` confianza (override manual),
- filas anuladas (incluir o no).

Sin confirmación explícita no se escribe nada.

### 4.4 Respaldo previo (JSON)

Antes de aplicar, serializar a JSON (en `scripts/division_compromisos/respaldos/`):
- la fila completa de `core.compromisos` afectada (todas las columnas),
- todas las filas hijas asociadas: hitos + historial, cortes, propuestas,
  conflictos, vínculos, demandas, formularios que la referencian, avance_reportes,
  ia_propuestas, y las 9 tablas de extensión 115,
- metadatos: fecha, usuario, rol, lote, clase_origen/destino por fila.

### 4.5 Aplicación transaccional con auditoría (implementada)

Implementada en `scripts/division_compromisos/apply.ts`. Por defecto ejecuta
**simulación read-only**; con `--apply` escribe. Pasos reales:

1. `BEGIN` y `set_config('app.rol_codigo','administrador',false)`.
2. Carga las filas y calcula el plan con `reglas.ts` (misma heurística que el
   dry-run). Excluye las filas anuladas salvo `--incluir-anuladas`; si hay
   filas `bloqueada`, aborta el lote.
3. `SELECT … FOR UPDATE` de cada fila del lote y verificación de `version` y
   `clase` (bloqueo optimista).
4. Escribe el respaldo JSON en `scripts/division_compromisos/respaldos/`
   (filas completas de `core.compromisos` + datos asociados + manifiesto).
5. Desactiva temporalmente `tg_compromisos_seguimiento`,
   `trg_chk_compromiso` y `trg_audit` dentro de la transacción para preservar
   `es_legado`, `version`, `fecha_ultima_actualizacion` y `updated_at` (la
   reclasificación no es un cambio efectivo de seguimiento). Los `CHECK` de
   Postgres siguen activos. Los triggers se reactivan antes del `COMMIT`; un
   error hace `ROLLBACK` y restaura su estado.
6. Por fila: `UPDATE core.compromisos SET clase=…` + conversiones
   (`cadencia_dias=21`, `madurez_probatoria='verbal'` para `accion_sensible`;
   `cadencia_meses=1` si faltara para `compromiso`/`multisectorial`), y
   `INSERT` en `audit.cambios` con `datos_antes`/`datos_despues` completos.
7. Verifica que los conteos de datos asociados no cambian y que ninguna fila
   viola los `CHECK` condicionados por clase.
8. `COMMIT` solo si todo el lote es válido.

`--probar-escritura` ejecuta todo el camino de escritura dentro de
`BEGIN … ROLLBACK` para validar `CHECK`s y triggers sin dejar cambios.

### 4.6 Rollback documentado

- **Rollback automático**: cualquier error en la transacción revierte el lote.
- **Rollback manual posterior**: restaurar desde el JSON de respaldo (§4.4)
  revirtiendo `clase` y campos convertidos a sus valores originales, con
  auditoría inversa.

Comando real:

```bash
node --experimental-strip-types scripts/division_compromisos/apply.ts \
  --rollback scripts/division_compromisos/respaldos/<respaldo>.json
```

Añade `--simular` para ejecutar el rollback dentro de `BEGIN … ROLLBACK` sin
dejar cambios. El rollback solo revierte filas cuyos valores actuales siguen
coincidiendo con los aplicados (si alguien las cambió después, las omite y lo
reporta) y registra la auditoría inversa en `audit.cambios`.

---

## 5 · Contrato del reporte

Formato: JSON (consola humana equivalente). Generado por `dry_run.ts`.

### 5.1 Raíz

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `generado_en` | string ISO | Timestamp del dry-run. |
| `modo` | string | `"READ-ONLY (BEGIN ... ROLLBACK)"`. |
| `check_constraint_clase` | string | Definición real del CHECK de `clase`. |
| `total_filas` | number | Filas en `core.compromisos`. |
| `filas_analizadas` | number | Filas procesadas (filtro `--codigo` opcional). |
| `resumen` | object | Agregados (§5.2). |
| `filas` | array | Resultado por fila (§5.3). |

### 5.2 `resumen`

| Campo | Tipo |
| --- | --- |
| `por_clase_propuesta` | `{compromiso, accion_sensible, multisectorial}` conteos |
| `por_confianza` | `{alta, media, baja}` conteos |
| `cambian_de_clase` | number |
| `con_advertencias` | number |
| `bloqueadas` | number |
| `requieren_conversion` | number |
| `por_tipo_advertencia` | `{codigo: conteo}` |

### 5.3 `filas[]`

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `codigo` | string | `codigo_compromiso`. |
| `clase_actual` | string | Clase hoy. |
| `clase_propuesta` | string | Clase propuesta por la heurística. |
| `confianza` | `alta/media/baja` | §2.2. |
| `scores` | `{compromiso, accion_sensible, multisectorial}` | Puntajes. |
| `motivos` | string[] | Señales que sumaron, con peso. |
| `requiere_conversion` | boolean | §2.3. |
| `bloqueada` | boolean | §2.3. |
| `advertencias` | array | `{codigo, severidad, detalle, datos}`. |
| `conteos` | object | hitos, hitos_historial, cortes, propuestas, conflictos, vinculos, demandas, formularios_ref, formularios_clase, ext115_filas, ext115_columnas, avance_reportes, ia_propuestas. |

### 5.4 Códigos de advertencia

| Código | Severidad | Disparo |
| --- | --- | --- |
| `CHK_CADENCIA_DIAS` | bloqueo | → accion_sensible con `cadencia_dias` NULL. |
| `CHK_MESA_REQUERIDA` | bloqueo | → multisectorial con `mesa_id` NULL. |
| `CHK_CASO_REQUERIDO` | bloqueo | → compromiso con `caso_id` NULL. |
| `CHK_CADENCIA_MESES` | bloqueo | → compromiso/multisectorial con `cadencia_meses` NULL. |
| `FUENTE_SUSTANTIVA_LATENTE` | advertencia/bloqueo | Estado sustantivo sin fuente (latente si `es_legado`). |
| `FUENTE_CON_EVIDENCIA` | bloqueo | accion_sensible `con_evidencia` sin fuente. |
| `HITOS_FUERA_DE_FOCO` | advertencia | Salir de accion_sensible con hitos. |
| `ACCION_SIN_HITOS` | advertencia | → accion_sensible con 0 hitos. |
| `CORTES_FUENTE_INVALIDA` | advertencia | Cortes sustantivos sin fuente vs nueva política. |
| `PROPUESTAS_HUERFANAS` | advertencia | Salir de multisectorial con propuestas/conflictos. |
| `FORMULARIO_REF_DESALINEADA` | advertencia | Formulario pincha el id y cambia la clase. |
| `FORMULARIO_CLASE_EXCLUYE` | info | Formularios por clase dejan de incluir la fila. |
| `DEMANDAS_EN_ACCION` | advertencia | → accion_sensible con demandas. |
| `VINCULOS_CRUZADOS` | info | Vínculos con el otro extremo de clase distinta. |
| `EXTENSIONES_115` | advertencia | Datos de extensión 115 al cambiar clase. |
| `FILA_ANULADA` | info | Fila en papelera. |

---

## 6 · Criterios de aceptación

1. **Read-only garantizado**: el dry-run no produce ninguna escritura; la sesión
   termina en `ROLLBACK`. Verificado: tras ejecutar, `core.compromisos` sigue con
   56 filas `clase='compromiso'`.
2. **Cobertura**: analiza las 56 filas reales; cada número del reporte proviene
   de una consulta real (conteos de hitos, cortes, propuestas, formularios,
   demandas, vínculos, extensiones).
3. **Propuesta explicable**: cada fila trae clase propuesta + confianza +
   motivos con pesos; empate conserva la clase actual.
4. **Advertencias previas**: toda transición con riesgo estructural
   (`CHK_*`), de fuente, de hitos, de formularios, de demandas o de extensiones
   genera advertencia con los datos reales que la disparan, **antes** de escribir.
5. **Bloqueos duros**: multisectorial sin mesa se marca `bloqueada`; no se
   inventan `mesa_id`, `caso_id` ni fuentes.
6. **Override manual**: el usuario puede fijar clase destino por fila/lote.
7. **Respaldo + auditoría + rollback**: la aplicación (pendiente) exige respaldo
   JSON previo, auditoría por fila y rollback automático/manual documentado.
8. **Sin efectos colaterales**: no se modifican migraciones, `lib/` ni Angular;
   write scope limitado a este documento y `scripts/division_compromisos/**`.

---

## 7 · Hallazgos reales del dry-run (ejecutado 2026-12-28)

Comando: `node --experimental-strip-types scripts/division_compromisos/dry_run.ts`

### 7.1 Totales reales

```
CHECK clase: clase IN ('compromiso','accion_sensible','multisectorial')
Filas en core.compromisos: 56 | analizadas: 56

Clase propuesta: {"compromiso":20,"accion_sensible":36,"multisectorial":0}
Confianza:       {"alta":28,"media":21,"baja":7}
Cambian de clase: 36 | con advertencias: 47 | bloqueadas: 0 | requieren conversión: 36

Advertencias por tipo:
  FUENTE_SUSTANTIVA_LATENTE   8
  CHK_CADENCIA_DIAS          36
  FORMULARIO_REF_DESALINEADA  1
  FORMULARIO_CLASE_EXCLUYE   36
  DEMANDAS_EN_ACCION          4
  FILA_ANULADA                3
  ACCION_SIN_HITOS            1
```

### 7.2 Extracto representativo por fila

```
CS-2012-0001_COMP001  compromiso → compromiso [alta] (C=9 A=3 M=0)
    [advertencia] FUENTE_SUSTANTIVA_LATENTE: «cumplido» sin fuente; exento por es_legado.
CS-2017-0001_COMP001  compromiso → accion_sensible [alta] (C=2 A=10 M=0) CONVERSIÓN
    [bloqueo] CHK_CADENCIA_DIAS: cadencia_dias NULL; fijar 21.
    [advertencia] FORMULARIO_REF_DESALINEADA: 2 formularios pinchan este id.
    [info] FORMULARIO_CLASE_EXCLUYE: 5 formularios por clase dejarían de incluirlo.
CS-2024-0001_COMP001  compromiso → accion_sensible [alta] (C=4 A=7 M=0) CONVERSIÓN
    [bloqueo] CHK_CADENCIA_DIAS …
    [advertencia] DEMANDAS_EN_ACCION: 3 demandas (origen ciudadano) en una acción.
CS-2024-0004_COMP002  compromiso → compromiso [alta] (C=10 A=4 M=0)
    [advertencia] FUENTE_SUSTANTIVA_LATENTE: «cumplido» sin fuente (ratificación de RD).
CS-2025-0011_COMP001  compromiso → compromiso [alta] (C=9 A=1 M=0)
    [info] FILA_ANULADA: en papelera; confirmar inclusión.
CS-2026-0010_COMP001  compromiso → accion_sensible [media] (C=3 A=5 M=0) CONVERSIÓN
    [bloqueo] CHK_CADENCIA_DIAS …
    [advertencia] ACCION_SIN_HITOS: 0 hitos; la vista quedaría vacía.
```

### 7.3 Lectura de los hallazgos

- **36 de 56** filas se proponen como `accion_sensible`: son las de texto
  operativo/infraestructura con hitos y delegación a áreas (ejecutar obra, DPA,
  expediente técnico, fiscalización, DIREPRO/IMARPE/FONDES…). **20** permanecen
  `compromiso` (promesas políticas, ratificaciones, cuotas, contratos, demandas).
- **0 multisectorial automáticas**: no hay `mesa_id` ni caso espejo; requiere
  asignación manual de mesa (la herramienta no la inventa).
- **36 requieren conversión** de cadencia (`cadencia_dias=21`) para no violar el
  CHECK. **0 bloqueadas** porque ninguna propuesta es multisectorial.
- **47 filas con advertencias**; el riesgo dominante es la conversión de cadencia
  (36) y la exclusión de formularios por clase (36). Riesgos semánticos: 4 con
  demandas en acción, 1 sin hitos, 8 con fuente sustantiva latente, 3 anuladas,
  1 con formulario que pincha su id.
- **Confianza**: 28 alta, 21 media, 7 baja. Las 7 `baja` (p. ej.
  `CS-2022-0002_COMP001/003/004/006`, `CS-2024-0004_COMP003`,
  `CS-2026-0012_COMP002`, `CS-2026-0015_COMP002`) requieren revisión manual.

> Estos resultados son una **propuesta heurística**, no una verdad de negocio.
> La decisión final es humana (override por fila). El valor de la herramienta es
> el **reporte de advertencias previo**, no el clasificador.

---

## 8 · Cómo ejecutar el dry-run y la aplicación

```bash
# Desde la raíz del repo (requiere NEON_OWNER_URL en .env):

# Dry-run read-only:
node --experimental-strip-types scripts/division_compromisos/dry_run.ts

# Reporte JSON en ruta personalizada:
node --experimental-strip-types scripts/division_compromisos/dry_run.ts --json ruta.json

# Una sola fila:
node --experimental-strip-types scripts/division_compromisos/dry_run.ts --codigo CS-2017-0001_COMP001

# Simulación de la aplicación (read-only, por defecto):
node --experimental-strip-types scripts/division_compromisos/apply.ts

# Prueba de escritura completa con ROLLBACK (valida CHECKs y triggers):
node --experimental-strip-types scripts/division_compromisos/apply.ts --probar-escritura

# Aplicar de verdad (respaldo JSON + transacción + auditoría):
node --experimental-strip-types scripts/division_compromisos/apply.ts --apply

# Rollback desde un respaldo:
node --experimental-strip-types scripts/division_compromisos/apply.ts --rollback scripts/division_compromisos/respaldos/<respaldo>.json
```

Los scripts son autocontenidos (solo `pg`); no importan repos de `lib/` ni
Angular. Node ≥ 22.12 (probado en v26). Salida: consola humana +
`scripts/division_compromisos/reporte_dry_run.json` (dry-run) o respaldo JSON
en `scripts/division_compromisos/respaldos/` (aplicación).

---

## 9 · Pendiente de aprobación del usuario (histórico)

> Aprobado y ejecutado el 2026-12-28; ver §10.

1. **Validar la heurística y los pesos** (§2) contra el criterio de negocio;
   ajustar frases/áreas ejecutoras si procede.
2. **Revisar las 7 filas de confianza baja** y las 36 propuestas a
   `accion_sensible` (override manual por fila).
3. **Decidir el destino multisectorial**: asignar `mesa_origen_id` manual a las
   filas que correspondan (hoy 0 candidatas automáticas).
4. **Aceptar los defaults de conversión** (`cadencia_dias=21`,
   `madurez_probatoria='verbal'`) o fijar otros por fila.
5. **Confirmar inclusión de las 3 filas anuladas**.
6. **Aprobar la implementación de la escritura** (§4.4–4.6: respaldo JSON,
   aplicación transaccional con auditoría, rollback).

---

## 10 · Aplicación ejecutada (2026-12-28)

- **Script:** `scripts/division_compromisos/apply.ts --apply`
- **Resultado:** 36 filas `compromiso → accion_sensible` (`cadencia_dias=21`,
  `madurez_probatoria='verbal'`). Distribución final: **20 `compromiso` /
  36 `accion_sensible` / 0 `multisectorial`**.
- **Filas anuladas:** las 3 (`CS-2025-0011_COMP001/002/003`) quedaron
  excluidas del lote e intactas (siguen `compromiso`, `cadencia_dias` NULL,
  `es_legado=true`, `version=1`).
- **Metadatos preservados:** `es_legado=true`, `version=1`,
  `fecha_ultima_actualizacion` y `updated_at` sin cambios en las 36 filas.
- **Datos asociados:** sin cambios (118 hitos, 118 historial, 18 demandas,
  9 formularios; el resto 0).
- **Auditoría:** 36 filas nuevas en `audit.cambios` (`tabla='core.compromisos'`,
  `accion='UPDATE'`, `rol_codigo='administrador'`).
- **Respaldo:** `scripts/division_compromisos/respaldos/division_compromisos_2026-12-28T23-25-58-475Z.json`
- **Rollback:**
  `node --experimental-strip-types scripts/division_compromisos/apply.ts --rollback scripts/division_compromisos/respaldos/division_compromisos_2026-12-28T23-25-58-475Z.json`
- **Verificación:** `listCommitments` con GUC de administrador devuelve
  `compromiso=20`, `accion_sensible=36`, `multisectorial=0`, `all=56`; 0
  violaciones de CHECK; rollback simulado revirtió 36/36 y volvió a 56
  `compromiso` dentro de la transacción.