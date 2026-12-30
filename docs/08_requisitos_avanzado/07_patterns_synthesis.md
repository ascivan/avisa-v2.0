# 07 — Patrones del sistema AVISA: deducción, búsqueda en toda la app y ramificaciones

**Fecha:** 2026-12-30
**Corrección de enfoque:** los ejemplos del usuario (compromisos → caso/reunión/reunión-caso; modal de crear actor; home de botones grandes) son **ilustrativos**, no el alcance. Este documento deduce los **patrones subyacentes** y los busca en **toda la aplicación** (base viva + SPA), mapeando sus ramificaciones en las interrelaciones de datos.
**Insumos:** `04_db_interrelationships.md`, `05_ui_modal_patterns.md`, `06_ui_navigation_patterns.md`, `00_diagnostics.md`, `03_ux_design_patterns.md`.

> **Informe final de oportunidades y tabla maestra de pendientes:** ver `00_diagnostics.md` §8 (oportunidades) y §9 (tabla maestra RF/transversales).

---

## 1. Los tres patrones subyacentes

| Familia | Patrón | Ejemplo que lo motivó | Dónde se busca |
|---|---|---|---|
| **F1** | **Asignación multi-padre / polimórfica** — una entidad puede colgar de varios tipos de padre, con padres opcionales, vínculos genéricos, puentes m:n y vínculos suaves | «Compromisos pueden asignarse a casos, reuniones, o reuniones vinculadas o no a casos» | Toda la base viva (FKs, tablas puente, tablas polimórficas) |
| **F2** | **Formulario/modal canónico único por entidad** — un solo componente de alta/edición reutilizado desde cualquier punto, con herencia de contexto; sin formularios ad-hoc duplicados | «Al crear un actor debe abrirse el modal de crear actor ya existente» | Toda la SPA (componentes de panel/modal/form, puntos de entrada) |
| **F3** | **Entrada/navegación homogénea por intención** — un launcher de botones grandes y un shell cuyos botones principales se comportan igual, organizado por intención (Entrada / Repositorios / Análisis / Productos) | «Página principal con botones grandes; todos los botones principales del shell funcionan igual» | Toda la SPA (rutas, shell, mecanismos de entrada) |

> La taxonomía Entrada/Repositorios/Análisis/Productos es el **patrón organizador** que conecta F1, F2 y F3: Entrada es donde se invocan los modales canónicos (F2) y se hacen las asignaciones multi-padre (F1); Repositorios/Análisis/Productos son las lecturas de esas mismas entidades.

---

## 2. F1 — Asignación multi-padre / polimórfica (base viva)

### 2.1 El patrón

Una entidad «hoja» puede pertenecer a **más de un padre** y a **padres opcionales**. En la base viva esto se implementa de **cuatro formas distintas** que conviven:

1. **FKs tipadas nullable** (multi-padre): la entidad tiene una columna FK por cada padre posible.
2. **Tablas polimórficas genéricas** (`entidad_tipo` + `entidad_id`, sin FK).
3. **Uniones discriminadas** (`tipo_origen` + columnas tipadas, o `CHECK num_nonnulls(...) = 1`).
4. **Tablas puente m:n** y **vínculos suaves** (auto-relaciones, arrays/JSON/texto).

### 2.2 Dónde ya existe (toda la base)

**a) FKs tipadas nullable (multi-padre)**

| Entidad | Padres opcionales (FK nullable) |
|---|---|
| `core.compromisos` | `caso_id` (CASCADE), `reunion_id` (NO ACTION), `mesa_id` (SET NULL), `demanda_id` (NO ACTION), `documento_origen_id` (NO ACTION), `documento_fuente_id` (SET NULL), `redefinido_de_id` (self) |
| `core.documentos` | `caso_id` (SET NULL), `reunion_id` (NO ACTION) |
| `core.demandas` | `caso_id` (CASCADE), `alerta_id` (SET NULL), `documento_origen_id` (NO ACTION) |
| `core.alertas_tempranas` | `caso_id` (CASCADE), `mesa_id` (NO ACTION) |
| `core.mesas_dialogo` | `caso_id` (SET NULL), `caso_conflicto_id` (SET NULL), `documento_respaldo_id` (SET NULL) |
| `core.reuniones_dialogo` | `caso_id` (NO ACTION) |
| `core.caso_nudo_critico` | `caso_id`, `compromiso_id`, `hito_id` |
| `core.actores` | `caso_ancla_id` (SET NULL), `organizacion_ancla_uid` (self, SET NULL) |
| `core.acuerdo_ospa_sni` | `ospa_actor_uid`, `planta_actor_uid`, `caso_id`, `fuente_documento_id` |
| `core.consulta_reniec` | `actor_uid`, `caso_id`, `integracion_id` |
| `core.output_contracts` | `caso_id`, `policy_snapshot_id`, `chat_commit_id`, `snapshot_id` |
| `core.proceso_instancia` | `alerta_id` (CASCADE), `caso_id` (CASCADE) + `tipo_origen` |
| `core.sugerencia` | `entidad_tipo` + `caso_id` |
| `core.cronologia_vinculos` | `alerta_id` (CASCADE) **o** `documento_id` (NO ACTION), `CHECK num_nonnulls(...) = 1` |

**b) Tablas polimórficas genéricas (`entidad_tipo` + `entidad_id`, sin FK)**

| Tabla | Columnas | CHECK de tipos | Integridad | Datos |
|---|---|---|---|---|
| `core.adjunto` | `entidad_tipo varchar(30) NOT NULL`, `entidad_id uuid NOT NULL` | `alerta`, `caso`, `compromiso`, `demanda`, `documento`, `hito`, `reunion` | Sin FK; índice `(entidad_tipo, entidad_id) WHERE anulado_en IS NULL` | 5 |
| `core.anulaciones` | `entidad_tipo`, `entidad_id uuid` | **Sin CHECK** | Sin FK, sin UNIQUE | 6 |
| `core.notificaciones` | `entidad_tipo`, `entidad_id uuid` (nullable) | `actor`, `alerta`, `caso`, `documento`, `local`, `organizacion` | Sin FK | 0 |
| `core.envios_comunicacion` | `entidad_tipo`, `entidad_id uuid` (nullable) | `NULL` o `caso` | Sin FK | 17 |
| `core.medios` | `entidad_tipo varchar(24)`, `entidad_id **text**` | `actor`, `caso`, `documento`, `local`, `organizacion`, `reunion` | Sin FK; `entidad_id` es texto | 145 |
| `core.tablero_tarjeta` | `entidad_tipo`, `entidad_id uuid` | `actor`, `alerta`, `caso`, `compromiso`, `demanda`, `documento`, `local`, `organizacion` | Sin FK; `UNIQUE (entidad_tipo, entidad_id)` | 0 |

**c) Vínculos suaves / auto-relaciones / arrays**

- `core.compromiso_vinculos` (`origen_id`, `destino_id`, `tipo`): **ambos extremos son FK a `core.compromisos`** — no es genérico.
- `core.actor_fusion` (actor↔actor), `core.caso_duplicado_descartado` (caso↔caso).
- `core.integraciones` (`entidad_origen_tipo`, `entidad_origen_id`, `entidad_destino_ref`).
- `core.compromiso_conflictos.propuesta_ids uuid[]`, `core.alertas_tempranas.actores_clave`/`demandas_inmediatas jsonb`, `core.evento.*_origen` (texto), `core.medios.entidad_id` (texto), `core.evento_asistencia.organizacion_id` (texto).
- Grafo polimórfico: `kag.nodos` (`tipo` + `ref_id`), `kag.aristas` (`origen_id`/`destino_id` → `kag.nodos`).
- Auditoría genérica: `audit.cambios` (`tabla` + `registro_id`), `core.cambio_normativo` (`tabla_objetivo` + `fila_id`).
- Predicción polimórfica: `forecast.predictions` (`target_type` + `target_id`); memo: `qda.memo` (`ambito` + `objeto_id`).

**d) Tablas puente m:n (23)**

`casos_actores`, `compromiso_actor_vinculo`, `compromiso_colaboradores`, `compromiso_demandas`, `compromiso_distritos`, `caso_distritos`, `caso_regiones`, `caso_lugares`, `caso_factores`, `alerta_especies`, `alertas_actores`, `demandas_actores`, `documento_actores`, `reunion_participantes`, `mesa_miembros`, `local_responsables`, `actor_membresia`, `actor_fusion`, `caso_duplicado_descartado`, `compromiso_vinculos`, `cronologia_vinculos`, `evento_asistencia`, `mesa_ficha`.

### 2.3 La brecha «compromiso ↔ reunión» y sus ramificaciones

- **Sí existe** `core.compromisos.reunion_id` (nullable, FK `core.reuniones_dialogo(id)` NO ACTION) e índice `ix_compromisos_reunion_id`.
- **Pero:** 0/56 compromisos lo usan; no hay FK inversa `reuniones_dialogo.compromiso_id`; no hay puente `compromiso_reunion`; `core.compromiso_vinculos` no sirve (solo compromiso↔compromiso); `core.reuniones_dialogo` no tiene `mesa_id` ni `compromiso_id` (solo `caso_id`, 0/36).
- **Conclusión:** el modelo permite **un** compromiso con **una** reunión, pero la relación está sin poblar y sin navegación inversa. Si un compromiso puede nacer de varias reuniones o una reunión de varios compromisos, el `reunion_id` único no alcanza.

**Brechas análogas (mismo patrón, otros pares):**

| Relación faltante | Estado actual |
|---|---|
| `reunión ↔ mesa` | `reuniones_dialogo` sin `mesa_id`; `mesas_dialogo` sin `reunion_id` |
| `reunión ↔ compromiso` (inversa / m:n) | solo `compromisos.reunion_id` nullable; 0 filas |
| `documento ↔ compromiso` | sin FK directa; solo `compromisos.documento_origen_id`/`documento_fuente_id` (0 filas) |
| `documento ↔ alerta` | sin FK directa; `core.documento_vinculo` (migración 93) no aplicada |
| `evento ↔ caso/reunión/mesa/compromiso` | `core.evento` sin FKs; solo `evento_asistencia` a actores |
| `demanda ↔ reunión/mesa` | `demandas` solo `caso_id`, `alerta_id`, `documento_origen_id` |
| `alerta ↔ reunión/compromiso/documento` | `alertas_tempranas` solo `caso_id`, `mesa_id` |
| `mesa ↔ reunión` | sin columna ni puente |
| `compromiso ↔ evento` | `compromiso_evento` no referencia `core.evento` (solo `usuario_id`) |
| `actor ↔ organización` | existe `actor_membresia`; no existe `actor_organizacion` |
| `anulación` genérica | `anulaciones.entidad_tipo/entidad_id` sin CHECK ni FK |

### 2.4 Inconsistencias de patrón (ramificaciones)

1. **Dos mecanismos para «vincular cualquier entidad»**: FKs tipadas nullable vs. tablas polimórficas sin FK. No hay regla única.
2. **`ON DELETE` heterogéneo** para el mismo padre: `caso_id` es `CASCADE` en compromisos/demandas/alertas, `SET NULL` en documentos/mesas, `NO ACTION` en reuniones.
3. **`entidad_id` con tipos distintos**: UUID en `adjunto`/`anulaciones`/`notificaciones`/`tablero_tarjeta`, pero **texto** en `medios` y `evento_asistencia.organizacion_id`.
4. **CHECK de tipos incompleto o ausente**: `anulaciones` no valida tipo; `notificaciones` no incluye `compromiso`/`reunion`; `adjunto` no incluye `actor`/`organizacion`.
5. **`compromiso_vinculos` parece genérico pero no lo es**.
6. **Cadena caso→mesa→reunión→compromiso incompleta** (`reuniones_dialogo` sin `mesa_id`).
7. **`core.evento` aislado** del grafo principal.
8. **`core.documentos` no es polimórfico** aunque `adjunto`/`medios` sí.
9. **`compromiso_evento` no enlaza `core.evento`**.
10. **`mesa_miembros.actor_uid` nullable** y 62/62 filas NULL.

### 2.5 Ramificación de diseño (qué debe expresar la UI)

- La asignación multi-padre se expresa como **selector de destino** (tipo + entidad), no como un padre fijo.
- La ficha debe mostrar la **cadena de pertenencia** (compromiso → reunión → caso) y navegar a cada eslabón.
- El mismo patrón aplica a **documentos, demandas, alertas, eventos** (no solo compromisos).
- Los tres subflujos de **Entrada** son exactamente los puntos donde ocurren estas asignaciones: Reuniones (reunión↔caso/mesa/compromiso), Procesar documentos (documento↔caso/reunión/compromiso/alerta), Seguimiento de Acuerdos (compromiso↔caso/reunión/mesa).
- Mientras la base no modele los vínculos faltantes, la UI no puede expresar el modelo futuro completo.

---

## 3. F2 — Formulario/modal canónico vs duplicado (SPA)

### 3.1 El patrón

Un único componente de alta/edición por entidad, reutilizado desde cualquier punto de invocación, con **herencia de contexto** (región, caso, reunión, organización). No debe haber formularios inline ad-hoc que reimplementen la misma alta.

### 3.2 Dónde existe el canónico (toda la SPA)

- **Actor**: `app-actor-panel-alta` (canónico, con modo `compacto`), reutilizado en 6 contenedores: shell, `actores.page`, `organizaciones.page`, `compromiso-panel`, `reunion-modal`, `vinculo-actores`.
- **Caso**: `app-caso-panel` (abierto por `?registrar=caso`).
- **Alerta**: `app-alerta-panel` (alta/edición/consulta).
- **Compromiso**: `app-compromiso-panel` (alta/edición/consulta).
- **Documento**: `app-documento-panel`.
- **Reunión**: `app-reunion-modal` (reutilizado en `reuniones` y `mesas`).
- **Sugerencia**: `app-sugerencia-form`.
- **Clima social**: `app-clima-social-crear`.
- **Primitivas compartidas**: `app-anular-panel` (8 usos), `app-adjuntos-panel` (4), `app-mensaje-panel` (4).

### 3.3 Dónde está duplicado

| Entidad | Implementaciones | Consecuencia |
|---|---|---|
| **Actor** | `app-actor-panel-alta` (canónico) + inline «Alta rápida de actor» en `casos/vincular-actor.component.ts` + alta mínima por fila en `resultados/lista-asistencia.component.ts` | Campos, validación y aviso de duplicados distintos; el actor queda «Por completar» sin pasar por el canónico |
| **Compromiso** | `app-compromiso-panel` (modo alta) vs `app-alta-seguimiento` (acción sensible / multisectorial), ambos contra `POST /v1/commitments` | Dos formularios con campos/UX distintos para el mismo endpoint |
| **Documento** | `app-documento-panel` vs `app-clima-social-crear` vs carga inline en `resultados.page.ts` | Tres altas de documento |
| **Demanda sin caso** | Modal inline en `demandas-sin-caso.page.ts` vs `app-demanda-panel` | Formulario propio |
| **Edición de caso** | Recuadros inline por campo (`abrirEdicion`) en `caso-detalle.page.ts` | Patrón distinto al de paneles |

### 3.4 Dónde falta el canónico

- **Mesa**: solo `app-mesa-panel` de consulta; sin alta/edición.
- **Local**: sin alta/edición; solo ficha + modal de mensaje.
- **Autoridad**: sin alta; solo edición vía `app-actor-panel`.
- **Institución**: solo lectura.
- **Producto/resultado**: sin alta como modal; carga inline en `resultados.page.ts`.
- **Subentidades de seguimiento** (hito, mediación, sensemaking, vínculos, escalamiento, sesión, percepción, devolución, vínculo actores): cada una con formulario inline dentro de su panel.
- **`actores.page.ts`**: `abrirAlta()` existe pero no está cableado a ningún botón.

### 3.5 Herencia de contexto (heterogénea)

- Shell → actor: **sin** región/caso.
- `actores.page` → actor: región del filtro.
- `organizaciones.page` → actor: región + `tipoInicial`.
- `compromiso-panel` → actor: región del espacio/caso.
- `reunion-modal` → actor: región visible.
- `vinculo-actores` → actor: `regionCaso`.
- Duplicados inline (`vincular-actor`, `lista-asistencia`): heredan solo parte (región) o nada.
- `actor-panel` → «Añadir nueva organización»: navega a `/directorio/organizaciones?alta=organizacion` y **pierde** el actor en edición.
- `+ Nuevo` → Clima social: navega sin `?crear=1` (no abre el modal).
- `?registrar=documento`: consumidor sin disparador en el shell.

### 3.6 Primitivas y base candidata

- Existentes: `tabla`, `barra-seleccion`, `boton-accion`, `exportar-menu`, `territorio-buscador`, `glosario`, `paginacion`, `rango-fechas`, `modal-salida` (`salirModal`, `esDialogoSuperior`).
- **Falta** una primitiva común de modal/drawer (scrim, cabecera, cuerpo, pie, foco atrapado, Escape, `salirModal`) que hoy está copiada en cada panel.

### 3.7 Ramificación de diseño

- La **Entrada** debe invocar siempre el modal canónico de cada entidad; el shell `+ Nuevo` y los botones de página deben converger en el mismo componente.
- El modal canónico debe aceptar **contexto** (caso/reunión/región/organización) como entrada, no reimplementarse.
- El modal canónico de **compromiso** debe incluir el **selector de destino** (F1).

---

## 4. F3 — Entrada/navegación homogénea (SPA)

### 4.1 El patrón

Un **launcher** de botones grandes como primera vista; un shell cuyos botones principales se comportan igual; una organización por **intención** (Entrada / Repositorios / Análisis / Productos).

### 4.2 Estado actual (toda la SPA)

- **Primera vista = `/mapa`** (tablero/mapa) para todos los roles; no hay home por rol.
- **No existe launcher**; la única página con tarjetas grandes es `/directorio` (3 tarjetas), **fuera de `ENLACES_NAV`**.
- **Botones del shell con 3 comportamientos**: enlace directo (barra, marca, búsqueda, notificaciones), dropdown que filtra (Ámbito), dropdown que navega con `?registrar=` (`+ Nuevo`) o monta panel (`ActorPanelAlta`, `ImportarPanel`).
- **Creación repartida**: Casos/Alertas/Actores solo por shell; Compromisos/Documentos/Sugerencias/Clima/Acciones/Multisectoriales con botón propio.
- **Query params**: `?registrar=` (caso, alerta, compromiso, demanda, documento), `?crear=1` (clima), `?alta=` (organizacion/institucion), `?abrir=`, `?q=`.
- **Inconsistencias**: clima sin `?registrar=`; `?registrar=documento` huérfano; rutas duplicadas (`/directorio/personas` vs `/actores`; `/organizaciones` vs `/instituciones`); etiqueta ≠ título; `/reportes` oculta; módulos fuera de alcance visibles; `/administracion/etl` sin guard; `data.titulo` muerto; `/mapa` no enlaza a `/casos` filtrado.
- **Roles**: solo se ocultan enlaces; no hay guards de rol ni home por rol.

### 4.3 IA actual vs propuesta

| Grupo actual (7) | Intención(es) que mezcla |
|---|---|
| PANORAMA TERRITORIAL | Análisis |
| PREVENCIÓN | Repositorios + Análisis |
| INTERVENCIÓN | Repositorios + Productos |
| SEGUIMIENTO | Repositorios |
| GESTIÓN DE IYC | Entrada + Repositorios + Productos |
| MI ESPACIO | Análisis + Repositorios + Transversal |
| ADMINISTRACIÓN | Transversal |

La taxonomía actual está organizada por **etapa del ciclo** y **área**, no por **intención**. La propuesta exige separar creación (Entrada), listados (Repositorios), tableros (Análisis) y salidas (Productos).

### 4.4 Ramificación de diseño

- El launcher es el punto de entrada que hace homogéneos los 4 modos.
- **Entrada** = F2 (modales canónicos) + F1 (asignación multi-padre).
- **Repositorios** = lectura de las mismas entidades (casos, reuniones, actores, documentos, compromisos…).
- **Análisis** = proyecciones (gestión territorial, dashboard, casos en 3 vistas).
- **Productos** = salidas (clima social, alertas tempranas, reportes, anexos).

---

## 5. Cómo se entrelazan F1, F2 y F3

| Patrón | Evidencia en datos | Evidencia en UI | Implicación de diseño |
|---|---|---|---|
| **F1** multi-padre | FKs nullable + tablas polimórficas + puentes; brecha compromiso↔reunión; cadena caso→mesa→reunión→compromiso incompleta | Selector de destino inexistente; ficha sin cadena de pertenencia | Selector de destino + cadena de pertenencia en ficha; modelar vínculos faltantes |
| **F2** modal canónico | — | `app-actor-panel-alta` reutilizado en 6 sitios pero 2 inline duplicados; compromiso/documento duplicados; faltan Mesa/Local/Autoridad/Institución/Producto | Un modal canónico por entidad + primitiva `app-modal`; herencia de contexto uniforme |
| **F3** navegación homogénea | — | Sin launcher; shell con 3 comportamientos; creación repartida; IA por etapa | Launcher + 4 modos; botones homogéneos; creación centralizada en Entrada |

**Intersección clave:** los tres subflujos de **Entrada** son el punto donde F1 y F2 se encuentran:
- **Reuniones** → reunión ↔ caso/mesa/compromiso (F1) + `app-reunion-modal` (F2).
- **Procesar documentos** → documento ↔ caso/reunión/compromiso/alerta (F1) + `app-documento-panel` (F2).
- **Seguimiento de Acuerdos** → compromiso ↔ caso/reunión/mesa (F1) + `app-compromiso-panel` (F2).

---

## 6. Inventario consolidado de instancias

### 6.1 F1 — instancias en la base

- **Multi-padre tipado:** `compromisos`, `documentos`, `demandas`, `alertas_tempranas`, `mesas_dialogo`, `reuniones_dialogo`, `caso_nudo_critico`, `actores`, `acuerdo_ospa_sni`, `consulta_reniec`, `output_contracts`, `proceso_instancia`, `sugerencia`, `cronologia_vinculos`.
- **Polimórfico genérico:** `adjunto`, `anulaciones`, `notificaciones`, `envios_comunicacion`, `medios`, `tablero_tarjeta`.
- **Puentes m:n:** 23 tablas (ver §2.2d).
- **Vínculos suaves / arrays / grafo:** `compromiso_vinculos`, `actor_fusion`, `caso_duplicado_descartado`, `integraciones`, `compromiso_conflictos.propuesta_ids`, `alertas_tempranas.actores_clave/demandas_inmediatas`, `evento.*_origen`, `kag.nodos/aristas`, `audit.cambios`, `forecast.predictions`, `qda.memo`.

### 6.2 F2 — instancias en la UI

- **Canónicos:** `actor-panel-alta`, `caso-panel`, `alerta-panel`, `compromiso-panel`, `documento-panel`, `reunion-modal`, `sugerencia-form`, `clima-social-crear`, `anular-panel`, `adjuntos-panel`, `mensaje-panel`.
- **Duplicados:** actor (2 inline), compromiso (`alta-seguimiento`), documento (clima/resultados), demanda sin caso, edición de caso.
- **Faltantes:** mesa, local, autoridad, institución, producto, subentidades de seguimiento.

### 6.3 F3 — instancias en la UI

- **Rutas:** 46 `path:` (5 superiores + 41 hijas).
- **Nav:** 29 entradas en 7 grupos (28 visibles).
- **Mecanismos de entrada:** enlace directo, dropdown que filtra, dropdown que navega (`?registrar=`), dropdown que monta panel, botones por página, query params (`?registrar=`, `?crear=1`, `?alta=`, `?abrir=`, `?q=`), formularios públicos por token, puntos de entrada alternativos (`/bandeja`, `/resumen`, `/direccion`, `/busqueda`, `/notificaciones`, `/directorio`).

---

## 7. Preguntas abiertas consolidadas

**F1 (datos):**
1. ~~¿`compromiso ↔ reunión` es 1:N (`compromisos.reunion_id`) o N:M (puente `compromiso_reunion`)?~~ **Resuelta (D-03): N:1 — se mantiene `compromisos.reunion_id`; no se crea puente N:M.**
2. ¿`reuniones_dialogo` debe tener `mesa_id` (y/o `compromiso_id`) para cerrar caso→mesa→reunión→compromiso?
3. ¿`core.documentos` mantiene FKs tipadas o migra a vínculo polimórfico (`documento_vinculo`, migración 93)?
4. ¿`core.anulaciones` valida `entidad_tipo` con CHECK/FK lógica?
5. ¿`core.medios.entidad_id` pasa a UUID?
6. ¿`core.evento` se enlaza a caso/reunión/mesa/compromiso o es deliberadamente externo?
7. ¿`compromiso_evento` referencia `core.evento` o es solo log?
8. ¿`mesa_miembros.actor_uid` pasa a NOT NULL?
9. ¿`actor_organizacion` existe como alias de `actor_membresia`?
10. ¿Qué política única de `ON DELETE` prevalece para `caso_id`?

**F2 (modales):**
11. ¿El alta de actor siempre pasa por `app-actor-panel-alta` (incluido `compacto`) y se eliminan los inline?
12. ¿`app-alta-seguimiento` converge en `app-compromiso-panel`?
13. ¿El shell ofrece «Documento» en `+ Nuevo` y «Clima social» con `?crear=1`?
14. ¿Se crea modal canónico para subentidades de seguimiento?
15. ¿Mesa/Local/Autoridad/Institución requieren alta/edición?
16. ¿`abrirAlta()` en `actores.page.ts` es código muerto o falta cablear botón?
17. ¿La edición inline de la ficha de caso se mantiene o se unifica con panel?

**F3 (navegación):**
18. ¿El launcher reemplaza a `/mapa` como primera vista o se crea en `/`? *(abierta; el nuevo shell reemplaza al actual, sin feature flag)*
19. ¿Qué pasa con `/directorio` (launcher oculto)?
20. ¿Se unifican `/directorio/personas`↔`/actores` y `/organizaciones`↔`/instituciones`?
21. ¿La creación vive solo en el shell o también en cada página?
22. ¿Se estandariza `?registrar=` para todos los tipos?
23. ¿`/administracion/etl` tiene guard de rol?
24. ¿Qué módulos fuera de alcance siguen en la barra?
25. ¿`/reportes` vuelve al menú o se retira?
26. ¿`/mesas` y `/casos/sin-caso` tienen entrada propia?
27. ¿Se usa `data.titulo` o se elimina?
28. ¿El menú se adapta por rol (reordenar/secciones) o basta ocultar?
29. ¿`/mapa` enlaza a `/casos` filtrado por región?
30. ¿Cómo se mapea la taxonomía propuesta a los 7 grupos actuales?
31. ¿Los formularios públicos por token se unifican en una URL?

> **Decisiones 2026-12-30 aplicables a este bloque:** D-01 (estados del caso sin cambios), D-02 (4 estados de compromiso/hito), D-03 (compromiso↔reunión N:1), D-04 (PII como deuda), D-05 (un rol por sesión), D-06 (excepción `direccion_oaipcs`), D-07 (`alcance_id`/`alcance_override` como está), D-08 (`gis.infraestructuras_puntos` como está), D-09 (clasificación 1–3 como está), D-10 (TAB-03/04/05 fuera de scope), D-11 (login para después), D-12 (Naturaleza de lado), D-13 (migración nula adecuada), D-14 (propagación segura de estados), D-15 (taxonomía actual correcta). El nuevo shell reemplaza al actual (sin feature flag).

---

## 8. Nota de método

- F1: consultas de solo lectura a la base viva Neon (`pg_constraint`, `information_schema`, `pg_class`, `pg_attribute`) — 842 FKs, 25 esquemas.
- F2/F3: inspección del código Angular (`angular/src/app`) y de las migraciones.
- No se modificó código ni base de datos.
- Este documento **corrige** la lectura literal de `03_ux_design_patterns.md`: los ejemplos se tratan como instancias de F1/F2/F3, no como el alcance.

---

## 9. Oportunidades derivadas

La lista completa de oportunidades está en `00_diagnostics.md` §8. Este documento aporta la evidencia de los patrones F1/F2/F3:

| Patrón | Oportunidades (00 §8) |
|---|---|
| F1 — asignación multi-padre / polimórfica | A-01…A-27, E-23…E-38 |
| F2 — modal canónico / formularios | B-01…B-30 |
| F3 — navegación / entrada homogénea | C-01…C-33 |
| Transversales | D-01…D-40 |
| Pantallas y UX | F-01…F-27 |
| Datos / DB | E-01…E-38 |
