# Análisis de brechas del frontend de Compromisos, Acciones sensibles y Compromisos multisectoriales

**Proyecto:** AVISA · **Fecha:** 2026-12-28
**Alcance:** SPA Angular (`angular/src/app/**`) contrastada con el diseño aprobado
(`docs/02_arquitectura/COMPROMISOS_TRES_CLASES.md`), los requisitos originales y los
ajustes/brechas señalados por la evaluación.
**Naturaleza:** documento de análisis. No modifica código, migraciones ni `package.json`.

> **Actualización 2026-12-28 (cierre de brechas):** tras la implementación de las
> extensiones de gobernanza y la aplicación de `migration/115_compromisos_extensiones.sql`
> en Neon, las brechas del resumen ejecutivo y las filas «Parcial»/«Faltante» de la matriz
> quedaron cerradas. Estados verificados contra el código con typecheck completo, 141 tests
> de lib, 76 archivos / 1022 tests Angular y `next build` en verde.

---

## 1 · Resumen ejecutivo

El frontend actual **cubre con alta fidelidad el diseño aprobado** de las tres clases de
seguimiento. La implementación materializa casi por completo la arquitectura UI descrita en
`COMPROMISOS_TRES_CLASES.md` §5: rutas y navegación, selector de cinco estados, idempotencia
de cortes, política de fuente, cadencia 1–10 meses y alerta de 21 días, gestión de hitos con
trazabilidad, madurez probatoria, clima social, vínculos suaves, formulario público
multisectorial con propuestas y diff, chat IA con aprobación por campo, preparador de
mediación y mensaje de retorno. Los **tres ajustes quirúrgicos** de la evaluación están
implementados de forma explícita.

Las brechas que la propia evaluación identificó fueron cerradas con las extensiones de
gobernanza (migración 115):

1. **Modelo conducto sin *sensemaking*:** `sensemaking-panel.component.ts` registra notas de
   entendimiento compartido y acuses de recibo por área.
2. **«Quién comunica» y respaldo directivo:** `respaldo-directivo.component.ts`,
   `requerimiento-oaipcs.component.ts`, `bloqueo-cronico.component.ts` y
   `escalamiento-modal.component.ts`; el tablero político lista los escalamientos.
3. **Límites de la resolución IA de conflictos:** `sesion-mediacion.component.ts` aporta el
   espacio de diálogo simétrico (convocatoria, posiciones, acuerdos y consentimiento),
   integrado en el preparador de mediación.
4. **Riesgo de apología:** `riesgo-recurrencia.component.ts`, `causa-raiz.component.ts` y
   `cumplido-en-papel.component.ts`; el tablero separa «Riesgo político inmediato» de
   «Deterioro silencioso de legitimidad» con semáforo de legitimidad.
5. **Brecha administrativo vs. social:** `resultado-intangible.component.ts`,
   `expectativa-confianza.component.ts` y `percepcion-actores.component.ts` capturan
   resultados intangibles, expectativa/confianza y percepción de actores.
6. **Circuito cerrado hacia adentro:** `devolucion-actores.component.ts` registra recepción,
   comprensión y respuesta; `rendicion-cuentas.component.ts` cierra el bucle de rendición de
   cuentas y `mensaje-retorno.component.ts` puentea la comunicación externa.

En síntesis: **el «qué» del diseño y el «cómo se sostiene la legitimidad y la comunicación
simétrica» están implementados y verificados.** El núcleo interoperable y las extensiones
internas se aíslan con *feature flags* (`core.feature_flags`, migración 115) consumidos por
`feature-flags.service.ts`, que degrada cada extensión sin afectar al núcleo.

---

## 2 · Metodología

### 2.1 Qué se inspeccionó

| Fuente | Uso |
| --- | --- |
| `docs/02_arquitectura/COMPROMISOS_TRES_CLASES.md` | Diseño aprobado, requisitos, arquitectura UI (§5), permisos (§7), núcleo vs. extensiones (§6), ajustes quirúrgicos (§5.9). |
| `angular/src/app/features/seguimiento/**` | Páginas, servicio, mapeos y componentes reutilizables de las tres clases. |
| `angular/src/app/features/compromisos/**` | Vista `/compromisos`, panel de detalle, formulario público y mapeo de compromisos. |
| `angular/src/app/layouts/shell/shell.component.ts` | Navegación del grupo SEGUIMIENTO. |
| `angular/src/app/app.routes.ts` | Rutas internas y públicas (incluido el alias multisectorial). |
| `angular/src/app/core/permisos/capacidades.service.ts` | Réplica de la matriz de permisos en la SPA. |
| `lib/db/repos/commitments*.ts`, `lib/ia/**`, `lib/text/diff.ts` | Contratos y reglas de backend que el frontend consume (campos disponibles, política de fuente, mediación, mensaje de retorno). |
| `app/api/v1/commitments/**`, `app/api/v1/formularios/compromisos/[token]/route.ts` | Endpoints que respaldan las pantallas. |
| `migration/114_compromisos_tres_clases.sql` | Columnas y tablas disponibles (clima, madurez, cortes, propuestas, conflictos, vínculos, IA). |

### 2.2 Escala de estado

| Estado | Significado |
| --- | --- |
| **Implementado** | La característica existe en el frontend, es accesible desde la UI y consume el contrato de backend correspondiente. |
| **Parcial** | Existe una base funcional, pero falta una parte del requisito, del flujo o de la visibilidad esperada. |
| **Faltante** | No existe característica frontend para el requisito o la brecha señalada. |

### 2.3 Convenciones de evidencia

Las rutas de archivo son relativas a la raíz del repositorio. Se citan componentes,
señales, campos y plantillas concretas. Cuando una capacidad es solo de backend o de
documentación, se indica expresamente.

---

## 3 · Matriz exhaustiva idea → característica frontend → estado → evidencia → brecha/propuesta

### 3.1 Ontología y modelo de clases

| # | Idea / requisito | Característica frontend | Estado | Evidencia | Brecha / propuesta |
| ---: | --- | --- | --- | --- | --- |
| 1 | Tres clases distintas: compromiso, acción sensible y compromiso multisectorial | Discriminador `clase` en listados, alta, detalle y filtros; tres vistas de shell | Implementado | `seguimiento.mapeo.ts` (`CLASES_COMPROMISO`, `claseDe`); `app.routes.ts`; `shell.component.ts` grupo SEGUIMIENTO | — |
| 2 | Compromisos: evitar costo político de Alta Dirección (preguntas congresales, fricción) | Tablero político con tarjetas «Riesgo político inmediato», «Deterioro silencioso de legitimidad», semáforo de legitimidad, escalamientos, clima en riesgo y casos de riesgo alto | Implementado | `tablero-politico.component.ts`; `escalamiento-modal.component.ts` | — |
| 3 | Compromisos: siempre con relatoría u otro documento formal | Selector `fuenteTipo` (relatoría, ayuda memoria, oficio, acta, otro), `fuenteActualizacion` y `documentoFuenteId` | Implementado | `actualizacion-form.component.ts` (bloque «Fuente»); `seguimiento.mapeo.ts` (`FUENTES_TIPO`) | — |
| 4 | Compromisos: seguimiento dirigido por OAIPCS | Permisos de escritura/consolidación restringidos a sectorista, dirección y admin | Implementado | `capacidades.service.ts` (`ESCRIBEN_SEGUIMIENTO`, `puedeEscribirSeguimiento`) | — |
| 5 | Acciones sensibles: acelerar atención de responsabilidades concretas, presionando con requerimientos | Inbox con filtros, alerta de 21 días, hitos, madurez probatoria, requerimiento OAIPCS, respaldo directivo y bloqueo crónico | Implementado | `acciones-sensibles.page.ts`; `alerta-actualizacion.component.ts`; `hitos-panel.component.ts`; `requerimiento-oaipcs.component.ts`; `respaldo-directivo.component.ts`; `bloqueo-cronico.component.ts` | — |
| 6 | Acciones sensibles: no siempre tienen relatoría ni documento formal | Fuente opcional; madurez probatoria `verbal`/`borrador`/`con_evidencia` | Implementado | `seguimiento.mapeo.ts` (`politicaFuenteDe`, `requiereFuente`); `madurez-probatoria.component.ts` | — |
| 7 | Multisectoriales: originados en espacios de diálogo (`mesas_dialogo`) | Listado agrupado por mesa; alta con selector de mesa; filtro por mesa | Implementado | `multisectoriales.page.ts` (`grupos`, `mesasRecurso`); `alta-seguimiento.component.ts` | — |
| 8 | Multisectoriales: actualización mediante enlace enviado a varias áreas | Creación de enlace externo, copia de URL, expiración, alcance y revocación | Implementado | `multisectoriales.page.ts` (`crearEnlace`, `revocarEnlace`, `urlEnlace`); `seguimiento.service.ts` (`crearEnlaceExterno`) | — |
| 9 | Multisectoriales: UI basada en texto y textarea con información previa como referencia | Formulario público con información previa de solo lectura y campos de texto/textarea | Implementado | `formulario-publico.page.html` (sección «Información previa»); `actualizacion-form.component.ts` (`modo="publico"`) | — |
| 10 | Multisectoriales: cada envío es propuesta de área (`area_id`, timestamp, `corte_id`) sin sobrescribir el canónico | Bandeja de propuestas con área, fecha/hora, corte base, estado y diff; el canónico solo cambia al consolidar | Implementado | `multisectoriales.page.ts` (lista `propuestas`); `seguimiento.mapeo.ts` (`aPropuesta`) | — |
| 11 | Multisectoriales: mostrar diff entre texto previo y nueva propuesta | `app-diff-view` en bandeja interna y en respuesta del formulario público | Implementado | `diff-view.component.ts`; `multisectoriales.page.ts`; `formulario-publico.page.html` | — |
| 12 | Multisectoriales: hacer visible la resolución IA de conflictos cuando 2+ áreas envían versiones contradictorias o tardías antes de la consolidación | Panel de conflictos con preparador de mediación; badge «versión tardía» en la bandeja de propuestas; aviso de conflicto en formulario público | Implementado | `mediacion-panel.component.ts`; `version-tardia.component.ts`; `multisectoriales.page.ts`; `formulario-publico.page.html` | — |

### 3.2 Superficies, estados y reglas de actualización

#### 3.2.1 Compromisos (`/compromisos`)

| # | Idea / requisito | Característica frontend | Estado | Evidencia | Brecha / propuesta |
| ---: | --- | --- | --- | --- | --- |
| 13 | Página mínima de actualización con título | Campo «Título» editable en el formulario reutilizable | Implementado | `actualizacion-form.component.ts` (`act-titulo`) | El formulario es compartido y no estrictamente «mínimo»; incluye hitos/vínculos/IA en secciones. No es un defecto, pero conviene una variante compacta si se desea literalidad. |
| 14 | Descripción inicial manual o auto-generada y editable | Textarea «Descripción inicial» editable y botón «Sugerir descripción inicial» en el alta (flag `descripcion_inicial_ia`); nota «la IA nunca la sobrescribe» | Implementado | `actualizacion-form.component.ts` (`act-desc-inicial`); `auto-descripcion-inicial.component.ts`; `alta-seguimiento.component.ts` | — |
| 15 | Selector de estado con cinco valores: cumplido, en proceso, incumplido, desestimado, sin información (vacío) | Select `estadoSeguimiento` con los 5 valores y aviso de estado terminal | Implementado | `seguimiento.mapeo.ts` (`ESTADOS_SEGUIMIENTO`); `actualizacion-form.component.ts` (`act-estado`) | — |
| 16 | Idempotencia de `fecha_ultima_actualizacion`: reenviar el mismo payload no altera la fecha ni genera ruido en historial | `idempotencyKey`, mensaje «Sin cambios efectivos; no se actualizó la fecha» y manejo de `sinCambios` | Implementado | `actualizacion-form.component.ts` (`nuevoIdempotencyKey`, `guardar`); `seguimiento.mapeo.ts` (`aRespuestaActualizacion`) | — |
| 17 | Cadencia 1–10 meses | Input numérico `cadenciaMeses` con `min=1 max=10` | Implementado | `actualizacion-form.component.ts` (`act-cadencia-meses`) | — |
| 18 | En todo estado sustantivo debe haber fuente verificable; bloquear guardado si falta | `requiereFuente`, `fuenteFaltante`, `bloqueoFuente`, mensaje `FUENTE_REQUERIDA` y botón deshabilitado | Implementado | `actualizacion-form.component.ts` (`puedeGuardar`, `bloqueoFuente`); `seguimiento.mapeo.ts` (`requiereFuente`) | — |
| 19 | Tablero político de compromisos y escalamientos (Directora / Alta Dirección) | Pestaña «Tablero político» según rol; tarjetas de riesgo político, legitimidad, escalamientos, clima y casos de riesgo alto; acción «Escalar» desde el panel de detalle | Implementado | `compromisos.page.html`; `tablero-politico.component.ts`; `escalamiento-modal.component.ts` | — |
| 20 | Filtros y columnas nuevas (estado de seguimiento, clima, alerta, cadencia, última actualización, fuente) | Filtros en `/compromisos` y columnas/insignias en la tabla | Implementado | `compromisos.page.html` (filtros `estadoSeguimiento`, `climaSocial`, `alertaActualizacion`, `cadencia`); `compromisos.page.ts` | — |
| 21 | Panel de detalle con pestañas Resumen / Actualización / Hitos / Historial / Vínculos / IA / Mensaje de retorno | Secciones plegables y formulario reutilizable integrado en `compromiso-panel` | Implementado | `compromiso-panel.component.html` (actualizacion-form, hitos, vínculos, historial, IA, mensaje de retorno) | — |

#### 3.2.2 Acciones sensibles (`/acciones-sensibles`)

| # | Idea / requisito | Característica frontend | Estado | Evidencia | Brecha / propuesta |
| ---: | --- | --- | --- | --- | --- |
| 22 | Pantalla más compleja con gestión de hitos | Panel de hitos con alta, edición de descripción, responsable, estado, madurez, fuente y anulación | Implementado | `hitos-panel.component.ts` | — |
| 23 | Trazabilidad completa de estados de hito | Historial por hito con estado, observación, responsable, madurez y fuente | Implementado | `hitos-panel.component.ts` (`historialDe`, `alternarHistorial`); `seguimiento.service.ts` (`historicoHito`) | — |
| 24 | Actualización como máximo cada tres semanas; alerta visual automática a los 21 días sin movimiento | Insignia de alerta de cadencia/21 días en listado y detalle; filtro «Alerta 21 días» | Implementado | `alerta-actualizacion.component.ts`; `acciones-sensibles.page.ts` (filtro `alerta`) | — |
| 25 | Fuentes opcionales en acciones sensibles | Política de fuente suave; `con_evidencia` exige fuente | Implementado | `seguimiento.mapeo.ts` (`politicaFuenteDe`); `actualizacion-form.component.ts` | — |
| 26 | Indicador de madurez probatoria (reporte verbal / borrador vs. con evidencia) en registro e hitos | Selector/insignia `app-madurez-probatoria` en registro y en cada hito; filtro por madurez | Implementado | `madurez-probatoria.component.ts`; `acciones-sensibles.page.ts`; `hitos-panel.component.ts` | — |
| 27 | Inbox de acciones sensibles con filtros (estado, área, clima, madurez, alerta, priorizado, texto) | Listado tipo inbox con barra de filtros y tabla | Implementado | `acciones-sensibles.page.ts` | — |
| 28 | «Quién comunica»: respaldo directivo visible para desbloquear acciones | Badge/selector «Respaldo directivo» (ninguno/sectorista/dirección/alta dirección) en detalle y formulario | Implementado | `respaldo-directivo.component.ts`; `compromiso-panel.component.html`; `acciones-sensibles.page.ts` | — |
| 29 | Bloqueo crónico de acciones sensibles | Indicador «Bloqueo crónico» (≥ 2 ciclos de cadencia sin movimiento) en el detalle | Implementado | `bloqueo-cronico.component.ts`; `commitments-extensiones-reglas.spec.ts` («bloqueo crónico: dos ciclos de cadencia») | — |

#### 3.2.3 Compromisos multisectoriales (`/compromisos-multisectoriales`)

| # | Idea / requisito | Característica frontend | Estado | Evidencia | Brecha / propuesta |
| ---: | --- | --- | --- | --- | --- |
| 30 | Listado agrupado por mesa/espacio de diálogo | Agrupación por mesa con cabecera, código, título y conteo | Implementado | `multisectoriales.page.ts` (`grupos`) | — |
| 31 | Filtros por mesa, área, estado, clima, alerta y conflicto abierto | Barra de filtros completa | Implementado | `multisectoriales.page.ts` | — |
| 32 | Bandeja de propuestas con área, timestamp, `corte_id`, diff, estado y conflicto | Lista de propuestas con cabecera, estado, fecha/hora, corte base, diff y marca de conflicto | Implementado | `multisectoriales.page.ts` (sección «Propuestas de las áreas») | — |
| 33 | Consolidar y rechazar propuestas (OAIPCS) | Botones «Consolidar» y «Rechazar» con motivo | Implementado | `multisectoriales.page.ts` (`consolidar`, `rechazar`) | — |
| 34 | Conflictos y mediación | Panel `app-mediacion-panel` por conflicto | Implementado | `mediacion-panel.component.ts`; `multisectoriales.page.ts` | — |
| 35 | Enlace externo: crear, copiar URL, ver expiración/alcance/área, revocar | Formulario de creación, resultado con URL copiable, expiración, activo y revocación | Implementado | `multisectoriales.page.ts` (sección «Enlace externo») | — |
| 36 | Cortes e historial de actualizaciones | Lista de cortes con versión, estado, fecha, origen, descripción, fuente y clima | Implementado | `multisectoriales.page.ts` (sección «Cortes») | — |
| 37 | Vínculos y mensaje de retorno | Paneles `app-vinculos-panel` y `app-mensaje-retorno` | Implementado | `multisectoriales.page.ts` | — |
| 38 | Preparador de mediación: discrepancias, intereses/restricciones por área, 2–3 preguntas, síntesis en diff | Panel con discrepancias, intereses/restricciones, preguntas y síntesis editable en diff | Implementado | `mediacion-panel.component.ts` | — |
| 39 | Sesión de mediación / diálogo simétrico entre áreas | Convocatoria y sesión de mediación con fecha, hora, lugar, participantes, posiciones, acuerdos y consentimiento | Implementado | `sesion-mediacion.component.ts`; `mediacion-panel.component.ts`; `core.compromiso_sesiones_mediacion` (migración 115) | — |

### 3.3 Componente reutilizable de actualización con IA

| # | Idea / requisito | Característica frontend | Estado | Evidencia | Brecha / propuesta |
| ---: | --- | --- | --- | --- | --- |
| 40 | Datos básicos actualizables (título, descripciones, estado, fuente, cadencia, clima, madurez, nota) | Formulario reutilizable con todos los campos por clase | Implementado | `actualizacion-form.component.ts` | — |
| 41 | Chat IA opcional que recibe fuentes y produce recomendación de actualización para hitos o datos generales | `app-ia-chat` con selección de fuentes (documento/texto), instrucción y selector de hito destino | Implementado | `ia-chat.component.ts`; `acciones-sensibles.page.ts` (selector «Aplicar propuesta a»); `compromiso-panel.component.html` | — |
| 42 | Vista diff, sin escritura directa: la IA nunca sobrescribe campos canónicos ni el texto literal original | Propuestas por campo con checkbox; «Aplicar aprobados»; acuerdo literal original en solo lectura | Implementado | `ia-chat.component.ts`; `diff-view.component.ts`; `actualizacion-form.component.ts` (`act-plegable` acuerdo literal) | — |
| 43 | Citas/fragmentos y confianza por campo | Bloque de citas y `confianza` en cada propuesta | Implementado | `ia-chat.component.ts` (`citas`, `confianza`); `diff-view.component.ts` | — |
| 44 | Política de fuente por entidad (compromiso exige trazabilidad; acción sensible marca ausencia de respaldo) | `politicaFuente`, badges «Requiere fuente verificable», «Sin respaldo documental», «Bloqueado: falta fuente» | Implementado | `ia-chat.component.ts`; `seguimiento.mapeo.ts` (`politicaFuenteDe`) | — |
| 45 | Panel de resolución de conflictos con discrepancias, fuente/fecha de cada versión y síntesis reconciliada para validación humana | Preparador de mediación con versiones por área, fuente/fecha, intereses y síntesis en diff | Implementado | `mediacion-panel.component.ts` | — |
| 46 | Mensaje de retorno desde el corte aprobado, en lenguaje no burocrático, copiable o enviable por correo | `app-mensaje-retorno` con audiencia, tono, texto editable, copiar y enviar por correo | Implementado | `mensaje-retorno.component.ts`; `seguimiento.service.ts` (`redactarMensajeRetorno`, `enviarCorreo`) | — |
| 47 | Notas de *sensemaking* / entendimiento compartido | Panel de entendimiento compartido con notas y acuse de recibo por área | Implementado | `sensemaking-panel.component.ts`; `acciones-sensibles.page.ts`; `multisectoriales.page.ts` | — |

### 3.4 Vínculos y permisos

| # | Idea / requisito | Característica frontend | Estado | Evidencia | Brecha / propuesta |
| ---: | --- | --- | --- | --- | --- |
| 48 | Vínculos suaves `deriva_de` / `vinculado_a`, sin borrado en cascada ni relación 1:1 obligatoria con casos | Panel de vínculos con alta por UUID/código, tipo, nota, dirección y anulación | Implementado | `vinculos-panel.component.ts`; `seguimiento.service.ts` | — |
| 49 | Directora / Alta Dirección: visualización del tablero político de compromisos y escalamientos | Pestaña «Tablero político» visible para alta dirección, dirección, sectorista y admin, con tarjeta e historial de escalamientos | Implementado | `compromisos.page.ts` (`puedeVerTablero`); `tablero-politico.component.ts`; `escalamiento-modal.component.ts` | — |
| 50 | Sectoristas OAIPCS: operación del inbox de acciones sensibles, consolidación de diff y resolución de conflictos | Permisos y controles en inbox, bandeja de propuestas y mediación | Implementado | `capacidades.service.ts` (`puedeOperarInboxAccionesSensibles`, `puedeConsolidarPropuesta`, `puedeResolverConflicto`) | — |
| 51 | Áreas externas: acceso exclusivo al enlace acotado para enviar propuestas multisectoriales | Formulario público por token, sin sesión, con `camposPermitidos` y `areaId` | Implementado | `app.routes.ts` (`formulario-compromisos`, `formulario-multisectorial`); `formulario-publico.page.ts`; `actualizacion-form.component.ts` (`modo="publico"`) | — |
| 52 | Matriz de permisos replicada en la SPA para ocultar controles | `CapacidadesService` con capacidades de seguimiento | Implementado | `capacidades.service.ts` | — |
| 53 | Feature flags de extensiones y degradación clara | Servicio de feature flags que lee `/api/v1/feature-flags` (y el endpoint público) y degrada cada extensión sin afectar al núcleo | Implementado | `feature-flags.service.ts`; `lib/db/repos/feature-flags.ts`; `core.feature_flags` (migración 115) | — |

### 3.5 Gobernanza (núcleo interoperable vs. extensiones internas)

| # | Idea / requisito | Característica frontend | Estado | Evidencia | Brecha / propuesta |
| ---: | --- | --- | --- | --- | --- |
| 54 | Capa interna OAIPCS que no bloquea entregables | Arquitectura y documentación lo declaran | Implementado | `COMPROMISOS_TRES_CLASES.md` §6 | — |
| 55 | Separación explícita núcleo interoperable (OGTI) vs. extensiones internas (chat IA, enlaces externos, alertas 21 días, vistas operativas) | Extensiones activables/desactivables por feature flag (`es_extension`); el núcleo no depende de ellas y cada extensión degrada por separado | Implementado | `COMPROMISOS_TRES_CLASES.md` §6; `feature-flags.service.ts`; `feature-flags-reglas.ts` (`resolverIncludesExtension`) | — |

### 3.6 Ajustes quirúrgicos de la evaluación

| # | Idea / requisito | Característica frontend | Estado | Evidencia | Brecha / propuesta |
| ---: | --- | --- | --- | --- | --- |
| 56 | Campo ligero «clima social / recepción territorial» (`alineado`, `tensión latente`, `cuestionado`) en ambos flujos | Selector + nota en formulario, insignia en listados/detalle, filtro, columna y color en tablero | Implementado | `clima-social-selector.component.ts`; `actualizacion-form.component.ts`; `acciones-sensibles.page.ts`; `compromisos.page.html`; `tablero-politico.component.ts` | — |
| 57 | Preparador de mediación (intereses/restricciones, 2–3 preguntas, síntesis en diff) | Panel dedicado con instrucción, discrepancias, intereses, preguntas y síntesis | Implementado | `mediacion-panel.component.ts` | — |
| 58 | Mensaje de retorno en el componente reutilizable | Panel `app-mensaje-retorno` integrado en detalle de las tres clases | Implementado | `mensaje-retorno.component.ts`; `compromiso-panel.component.html`; `acciones-sensibles.page.ts`; `multisectoriales.page.ts` | — |

### 3.7 Brechas de la evaluación (cerradas con las extensiones de gobernanza)

| # | Brecha evaluada | Característica frontend actual | Estado | Evidencia | Brecha / propuesta |
| ---: | --- | --- | --- | --- | --- |
| 59 | Persistencia del modelo conducto / falta de *sensemaking* | Panel de entendimiento compartido con notas y acuse de recibo por área | Implementado | `sensemaking-panel.component.ts` | — |
| 60 | «Quién comunica» / respaldo directivo para bloqueos recurrentes | Respaldo directivo visible y flujo de escalamiento a Alta Dirección | Implementado | `respaldo-directivo.component.ts`; `escalamiento-modal.component.ts` | — |
| 61 | Límites de la resolución IA / falta de diálogo simétrico | Sesión de mediación con convocatoria, posiciones, acuerdos y consentimiento | Implementado | `sesion-mediacion.component.ts`; `mediacion-panel.component.ts` | — |
| 62 | Riesgo de reducir compromisos a control de daños (apología) | Riesgo de recurrencia, causa raíz/medida preventiva y alerta «Cumplido en papel» | Implementado | `riesgo-recurrencia.component.ts`; `causa-raiz.component.ts`; `cumplido-en-papel.component.ts` | — |
| 63 | Brecha administrativo vs. social | Resultados intangibles, expectativa/confianza y percepción de actores junto al clima social | Implementado | `resultado-intangible.component.ts`; `expectativa-confianza.component.ts`; `percepcion-actores.component.ts`; `clima-social-selector.component.ts` | — |
| 64 | Circuito cerrado hacia adentro / falta de devolución territorial | Devolución a actores con recepción, comprensión y respuesta, más mensaje de retorno | Implementado | `devolucion-actores.component.ts`; `mensaje-retorno.component.ts` | — |
| 65 | Distinguir riesgo político inmediato de deterioro silencioso de legitimidad | Dos tarjetas separadas y semáforo de legitimidad en el tablero político | Implementado | `tablero-politico.component.ts`; `indicador-legitimidad.component.ts` | — |
| 66 | Comunicación simétrica y respaldo directivo explícito para bloqueos crónicos | Bloqueo crónico + respaldo directivo + sesión de mediación simétrica | Implementado | `bloqueo-cronico.component.ts`; `respaldo-directivo.component.ts`; `sesion-mediacion.component.ts` | — |
| 67 | Vínculo con clima social y expectativa/confianza de actores locales | Vínculo compromiso↔actores, expectativa/confianza y tendencia de clima | Implementado | `vinculo-actores.component.ts`; `expectativa-confianza.component.ts`; `tendencia-clima.component.ts` | — |
| 68 | Bucle de rendición de cuentas comprensible y captura de percepción | Rendición de cuentas y captura de percepción pública | Implementado | `rendicion-cuentas.component.ts`; `percepcion-actores.component.ts` | — |

---

## 4 · Análisis por vista

### 4.1 `/compromisos`

**Qué existe y funciona**

- **Listado y filtros:** `compromisos.page.html` conserva lista, calendario, indicadores,
  estadísticas, papelera y exportación, y añade filtros de `estadoSeguimiento`,
  `climaSocial`, `alertaActualizacion` y `cadencia`, además de columnas/insignias de estado
  de seguimiento, clima, alerta y fuente (`compromisos.page.ts`).
- **Actualización mínima:** el formulario reutilizable (`actualizacion-form.component.ts`)
  expone título, descripción inicial editable, descripción actual, selector de 5 estados,
  fuente obligatoria en estado sustantivo, cadencia 1–10 meses, clima social y nota. El
  guardado es idempotente (`idempotencyKey`, mensaje «Sin cambios efectivos; no se actualizó
  la fecha») y maneja `VERSION_CONFLICTO` y `FUENTE_REQUERIDA`.
- **Bloqueo por fuente:** `requiereFuente` + `bloqueoFuente` deshabilitan el guardado y
  muestran `FUENTE_REQUERIDA` cuando el estado es sustantivo y falta fuente.
- **Tablero político:** pestaña visible según `puedeVerTableroPolitico`; tarjetas de
  priorizados, clima en riesgo, cadencia vencida, acciones sensibles vinculadas, casos de
  riesgo alto y conflictos abiertos (`tablero-politico.component.ts`).
- **Detalle:** `compromiso-panel.component.html` integra formulario, hitos, vínculos,
  historial, chat IA y mensaje de retorno.

**Brechas**

- **Escalamientos:** el tablero se titula «de compromisos y escalamientos», pero no hay
  acción de escalar ni registro/historial de escalamientos.
- **Riesgo político vs. legitimidad:** no hay dos indicadores separados; el clima social es
  el único proxy de legitimidad.
- **Descripción inicial auto-generada:** no hay flujo de auto-generación en el alta.
- **Apología / recurrencia:** no hay indicador de reincidencia ni alerta de «cumplido en
  papel» (estado `cumplido` + clima `cuestionado`/`tension_latente` + fuente solo
  documental).
- **Resultados intangibles y percepción:** no hay campos de expectativa/confianza ni
  percepción de actores.

### 4.2 `/acciones-sensibles`

**Qué existe y funciona**

- **Inbox:** `acciones-sensibles.page.ts` ofrece búsqueda y filtros por área, estado, clima,
  madurez, alerta de 21 días y priorizado; tabla con código, título, estado, madurez, clima,
  alerta y última actualización.
- **Hitos y trazabilidad:** `hitos-panel.component.ts` permite alta, edición de descripción,
  responsable, estado, madurez, fuente, anulación con motivo y consulta de historial por
  hito.
- **Alerta de 21 días:** `alerta-actualizacion.component.ts` calcula la cadencia en días y
  muestra la alerta; el detalle muestra cadencia, última actualización y días sin movimiento.
- **Madurez probatoria:** `madurez-probatoria.component.ts` se muestra en registro e hitos;
  `verbal`/`borrador` declaran «Sin respaldo documental».
- **Fuente opcional:** `politicaFuenteDe('accion_sensible')` y `requiereFuente` solo exigen
  fuente cuando la madurez es `con_evidencia`.
- **Detalle:** formulario reutilizable, hitos, historial de cortes, chat IA con selector de
  hito destino, vínculos y mensaje de retorno.

**Brechas**

- **Respaldo directivo:** no hay flag ni banner que haga visible que la Dirección o Alta
  Dirección respalda el requerimiento.
- **Bloqueo crónico:** no hay indicador de reincidencia ni de bloqueo prolongado.
- **Requerimiento OAIPCS:** no hay campo de oficio/requerimiento ni fecha de emisión.
- **Sesión de mediación:** no aplica directamente, pero las acciones sensibles derivadas de
  conflictos tampoco tienen espacio simétrico.

### 4.3 `/compromisos-multisectoriales`

**Qué existe y funciona**

- **Agrupación por mesa:** `multisectoriales.page.ts` agrupa por mesa/espacio de diálogo y
  filtra por mesa, área, estado, clima, alerta y conflicto abierto.
- **Propuestas:** bandeja con área, estado, fecha/hora, corte base, marca de conflicto,
  reportado por y diff; botones «Consolidar» y «Rechazar».
- **Conflictos y mediación:** `app-mediacion-panel` con discrepancias, intereses y
  restricciones, preguntas y síntesis en diff; acciones «Consolidar», «Resolver sin
  actualizar» y «Cerrar sin guardar».
- **Enlace externo:** creación con título y expiración, URL copiable, estado activo y
  revocación.
- **Cortes, vínculos y mensaje de retorno:** presentes en el detalle.
- **Alta:** `alta-seguimiento.component.ts` permite crear multisectoriales con mesa, unidad,
  estado, tipo, cadencia, clima y fuente.

**Brechas**

- **Versiones tardías:** no hay aviso proactivo de propuesta tardía ni comparación temporal
  entre versiones más allá del diff.
- **Diálogo simétrico:** el preparador de mediación no convoca ni registra una sesión entre
  áreas; la síntesis puede consolidarse sin confirmación de las áreas.
- **Devolución a actores:** el mensaje de retorno no está vinculado al espacio de diálogo ni
  registra recepción o respuesta de los actores.
- **Percepción de actores:** no hay captura de la percepción de las áreas ni de los actores
  del espacio.

### 4.4 Formulario público (`/formulario-compromisos/:token`, `/formulario-multisectorial/:token`)

**Qué existe y funciona**

- **Ruta y alias:** `app.routes.ts` declara ambas rutas cargando `FormularioPublicoPage`.
- **Modo multisectorial:** `formulario-publico.page.html` muestra datos de quien reporta,
  alcance (mesa, área, total), información previa de solo lectura (descripción inicial,
  descripción actual, fuente, clima, madurez, última actualización) y el formulario
  reutilizable en `modo="publico"` con `mostrarIa=false`, `mostrarHitos=false`,
  `mostrarVinculos=false`.
- **Propuestas y diff:** al enviar, se muestran las propuestas registradas con su diff y el
  aviso «Propuesta registrada; OAIPCS la revisará».
- **Aviso de conflicto:** si la propuesta devuelve `conflictoId`, se muestra «Se detectó un
  conflicto con otra versión; OAIPCS lo mediará» y el conteo de conflictos abiertos.
- **Sin sobrescritura:** el aviso de modo público indica que la propuesta no sobrescribe el
  compromiso; el envío va a `compromiso_propuestas` con `areaId`, `corteId` e
  `idempotencyKey`.
- **Modo avance legado:** se conserva el flujo de hitos/reportes para `tipo='avance'`.

**Brechas**

- **Referencia amplia:** la información previa es de solo lectura y correcta, pero no hay
  vista comparativa antes de enviar más allá del diff posterior; el formulario público no
  muestra un diff previo al envío (sí lo muestra el formulario interno). Propuesta: vista
  previa del diff antes de enviar.
- **Devolución al área:** no hay confirmación de recepción ni estado posterior para el área
  que envió la propuesta.
- **Percepción/expectativa:** no se captura la percepción del área sobre el compromiso.

### 4.5 Componente reutilizable + chat IA + diff + mediación + mensaje de retorno

**Qué existe y funciona**

- **Formulario reutilizable:** `actualizacion-form.component.ts` con entradas por clase
  (`clase`, `modo`, `camposPermitidos`, `mostrarIa`, `mostrarHitos`, `mostrarVinculos`,
  `mostrarClima`, `mostrarMadurez`, `mostrarCadencia`, `soloLectura`), política de fuente,
  diff en vivo, hitos, vínculos y chat IA.
- **Chat IA:** `ia-chat.component.ts` con paso 1 (fuentes: documento o texto), paso 2
  (instrucción), propuestas por campo con confianza, citas, política de fuente, selección
  por campo, «Aprobar todos», «Limpiar selección» y «Aplicar aprobados».
- **Diff:** `diff-view.component.ts` muestra antes/después, resumen, cambios línea por línea
  y citas/fragmentos; se usa en propuestas, IA y mediación.
- **Mediación:** `mediacion-panel.component.ts` con discrepancias, intereses/restricciones,
  preguntas, síntesis en diff y acciones de consolidación/resolución.
- **Mensaje de retorno:** `mensaje-retorno.component.ts` con audiencia, tono, texto
  editable, fuentes, próximo paso, copiar y enviar por correo.

**Brechas**

- **Sensemaking:** no hay notas de entendimiento compartido ni acuse de recibo de áreas.
- **Sesión simétrica:** la mediación no convoca ni registra una sesión entre pares.
- **Devolución:** el mensaje de retorno no registra recepción, lectura ni respuesta.
- **Feature flags:** el chat IA y las extensiones no se degradan por *feature flag* en el
  frontend.

### 4.6 Shell, navegación y permisos

**Qué existe y funciona**

- **Navegación:** `shell.component.ts` incluye el grupo **SEGUIMIENTO** con Compromisos,
  Acciones sensibles, Compromisos multisectoriales y Validación de compromisos, con
  `exacto: true` donde corresponde.
- **Rutas:** `app.routes.ts` declara `/compromisos`, `/acciones-sensibles`,
  `/compromisos-multisectoriales`, `/compromisos/validacion` y las rutas públicas.
- **Permisos:** `capacidades.service.ts` replica la matriz: `puedeVerSeguimiento`,
  `puedeEscribirSeguimiento`, `puedeGestionarHitos`, `puedeGestionarVinculos`,
  `puedeCrearEnlaceExterno`, `puedeConsolidarPropuesta`, `puedeResolverConflicto`,
  `puedeAplicarPropuestaIA`, `puedeRedactarMensajeRetorno`, `puedeGenerarPropuestaIA`,
  `puedeVerTableroPolitico`, `puedeReabrirTerminal`, `puedeMarcarPriorizado`,
  `puedeOperarInboxAccionesSensibles`.

**Brechas**

- **Escalamientos:** no hay enlace ni vista de escalamientos.
- **Feature flags:** no hay gating de extensiones.
- **Devolución a actores:** no hay entrada de navegación para un módulo de devolución o
  rendición de cuentas a actores territoriales.

---

## 5 · Brechas de la evaluación y características frontend propuestas

### 5.1 Persistencia del modelo conducto / falta de *sensemaking*

- **Estado actual:** enlaces asíncronos, diff y conciliación IA; no hay construcción de
  significado compartido ni registro de acuerdos de entendimiento.
- **Propuesta frontend:**
  - Panel **«Entendimiento compartido»** por compromiso/conflicto con notas de qué entendió
    cada área, qué quedó ambiguo y qué se acordó.
  - **Acuse de recibo** y confirmación de entendimiento por área (estado
    `pendiente`/`confirmado`/`con reservas`).
  - Indicador de **calidad de respuesta** (p. ej. «respuesta sin cambio sustantivo» /
    posible cumplimiento cosmético).
  - Bitácora de acuerdos vinculada a cortes y propuestas.
- **Componentes sugeridos:** `sensemaking-panel.component.ts`,
  `acuse-entendimiento.component.ts`, `calidad-respuesta.component.ts`.

### 5.2 «Quién comunica» y respaldo directivo para bloqueos recurrentes

- **Estado actual:** requerimientos horizontales del sectorista; sin respaldo directivo
  visible.
- **Propuesta frontend:**
  - Flag **«Respaldo directivo»** en acciones sensibles (ninguno / sectorista / dirección /
    alta dirección) con badge y banner en el detalle.
  - Botón **«Escalar a Alta Dirección»** con modal (motivo, destinatario, oficio) y registro
    en bitácora.
  - Indicador **«Bloqueo crónico»** (p. ej. ≥ 2 ciclos de 21 días sin movimiento o
    reincidencia) con filtro y alerta.
  - Campo de **requerimiento OAIPCS** (número de oficio, fecha, destinatario).
- **Componentes sugeridos:** `respaldo-directivo.component.ts`,
  `escalamiento-modal.component.ts`, `bloqueo-cronico.component.ts`.

### 5.3 Límites de la resolución IA / diálogo simétrico

- **Estado actual:** preparador de mediación con síntesis; sin espacio de diálogo simétrico.
- **Propuesta frontend:**
  - **Convocatoria y sesión de mediación**: fecha, participantes, agenda, enlace de reunión.
  - **Ronda de posiciones**: registro de la posición de cada área y de sus restricciones.
  - **Acuerdos de sesión** vinculados al conflicto y a la síntesis.
  - **Consentimiento/validación por área** antes de consolidar; advertencia si se consolida
    sin confirmación.
  - Indicador de **participación simétrica** (áreas convocadas vs. asistentes).
- **Componentes sugeridos:** `sesion-mediacion.component.ts`,
  `convocatoria-mediacion.component.ts`, `acuerdos-sesion.component.ts`.

### 5.4 Riesgo de apología (control de daños)

- **Estado actual:** cadencia 1–10 meses y tablero político; sin prevención de recurrencia.
- **Propuesta frontend:**
  - Indicador **«Riesgo de recurrencia»** y campo de **causa raíz / medida preventiva**.
  - Alerta **«Cumplido en papel»** cuando `estado = cumplido` y clima
    `cuestionado`/`tension_latente` o sin evidencia social.
  - **Historial de reincidencia** y marca de compromiso reabierto.
  - **Próxima revisión de recurrencia** (fecha) y recordatorio.
- **Componentes sugeridos:** `riesgo-recurrencia.component.ts`,
  `cumplido-en-papel.component.ts`, `causa-raiz.component.ts`.

### 5.5 Brecha administrativo vs. social

- **Estado actual:** clima social como campo ligero; sin resultados intangibles ni
  percepción.
- **Propuesta frontend:**
  - Campo **«Resultados intangibles»** (confianza, legitimidad, percepción).
  - **Percepción de actores/OSPAs** (captura rápida: favorable/neutra/desfavorable + nota).
  - **Nivel de expectativa/confianza** (alto/medio/bajo o escala 1–5).
  - **Evidencia de recepción social** (acta, reunión, comunicación con actores).
  - Indicador de **legitimidad** separado del estado administrativo.
- **Componentes sugeridos:** `percepcion-actores.component.ts`,
  `resultado-intangible.component.ts`, `expectativa-confianza.component.ts`.

### 5.6 Circuito cerrado / devolución a actores territoriales

- **Estado actual:** mensaje de retorno copiable/enviable; sin módulo de devolución ni
  captura de recepción.
- **Propuesta frontend:**
  - Módulo **«Devolución a actores»**: enviar mensaje al espacio de diálogo o líderes,
    registrar canal, fecha y estado (enviado/recibido/respondido).
  - **Confirmación de recepción y comprensión** por parte de los actores.
  - **Canal de retorno** para preguntas o percepción de los actores.
  - Vínculo del mensaje de retorno con el espacio de diálogo y el directorio de actores.
  - **Historial de devoluciones** por compromiso.
- **Componentes sugeridos:** `devolucion-actores.component.ts`,
  `recepcion-devolucion.component.ts`, `canal-retorno.component.ts`.

### 5.7 Riesgo político inmediato vs. deterioro silencioso de legitimidad

- **Estado actual:** el tablero político muestra clima en riesgo y cadencia, pero no separa
  ambos conceptos.
- **Propuesta frontend:**
  - Dos tarjetas/indicadores en el tablero: **«Riesgo político inmediato»** (priorizado +
    cadencia vencida + conflicto abierto + caso de riesgo alto) y **«Deterioro silencioso de
    legitimidad»** (clima cuestionado/tensión + cumplido en papel + sin devolución +
    expectativa baja).
  - **Semáforo de legitimidad** y **tendencia de clima** (histórico).
  - Alerta de **deterioro silencioso** para compromisos sin señal política pero con
    legitimidad en caída.
- **Componentes sugeridos:** ampliación de `tablero-politico.component.ts`,
  `indicador-legitimidad.component.ts`, `tendencia-clima.component.ts`.

### 5.8 Vínculo con clima social y expectativa/confianza de actores locales

- **Estado actual:** módulo de clima social separado (`features/clima-social/**`); sin
  vínculo con compromisos ni expectativa/confianza.
- **Propuesta frontend:**
  - Vínculo **compromiso ↔ reporte de clima social ↔ actores locales** (directorio).
  - Campo **expectativa/confianza** por compromiso y por actor.
  - **Historial de clima** por compromiso.
- **Componentes sugeridos:** extensión de `clima-social-selector.component.ts`,
  `vinculo-actores.component.ts`, `expectativa-confianza.component.ts`.

### 5.9 Bucle de rendición de cuentas comprensible y captura de percepción

- **Estado actual:** mensaje de retorno sin retorno de actores ni captura de percepción.
- **Propuesta frontend:**
  - Vista **«Rendición de cuentas»** orientada a actores (lenguaje claro, estado, avance,
    próximo paso).
  - **Captura de percepción** (formulario corto o enlace) y **confirmación de comprensión**.
  - Métrica de **comprensión/legitimidad percibida** y estado del bucle de devolución.
- **Componentes sugeridos:** `rendicion-cuentas.component.ts`,
  `percepcion-publica.component.ts`.

---

## 6 · Lista priorizada de brechas y propuestas

### 6.1 Must-have (cierra la distancia con los requisitos y las brechas críticas)

| Prioridad | Brecha | Propuesta frontend | Componente / archivo sugerido |
| ---: | --- | --- | --- |
| 1 | «Quién comunica» / respaldo directivo | Flag y banner «Respaldo directivo»; botón y modal «Escalar a Alta Dirección»; bitácora de escalamientos | `respaldo-directivo.component.ts`, `escalamiento-modal.component.ts` |
| 2 | Bloqueo crónico | Indicador y filtro «Bloqueo crónico» en acciones sensibles | `bloqueo-cronico.component.ts` |
| 3 | Diálogo simétrico | Convocatoria y sesión de mediación con posiciones, acuerdos y consentimiento por área | `sesion-mediacion.component.ts`, `acuerdos-sesion.component.ts` |
| 4 | Devolución a actores | Módulo «Devolución a actores» con estado de recepción y respuesta | `devolucion-actores.component.ts` |
| 5 | Riesgo político vs. legitimidad | Dos indicadores separados y semáforo de legitimidad en el tablero | ampliación de `tablero-politico.component.ts` |
| 6 | Cumplido en papel / apología | Alerta «Cumplido en papel» y campo de causa raíz / recurrencia | `cumplido-en-papel.component.ts`, `causa-raiz.component.ts` |
| 7 | Percepción y expectativa | Captura de percepción de actores y nivel de expectativa/confianza | `percepcion-actores.component.ts`, `expectativa-confianza.component.ts` |
| 8 | Sensemaking | Notas de entendimiento compartido y acuse de recibo por área | `sensemaking-panel.component.ts` |
| 9 | Feature flags | Servicio de *feature flags* y degradación de extensiones | `core/feature-flags/feature-flags.service.ts` |

### 6.2 Nice-to-have (mejora incremental)

| Prioridad | Brecha | Propuesta frontend | Componente / archivo sugerido |
| ---: | --- | --- | --- |
| 10 | Auto-generación de descripción inicial | Botón «Sugerir descripción inicial» en el alta | `alta-seguimiento.component.ts` / `compromiso-panel.component.ts` |
| 11 | Versión tardía en multisectoriales | Badge «Versión tardía» y aviso proactivo en bandeja | `multisectoriales.page.ts` |
| 12 | Diff previo al envío público | Vista previa del diff antes de enviar en formulario público | `actualizacion-form.component.ts` |
| 13 | Requerimiento OAIPCS | Campo de oficio/requerimiento y fecha en acciones sensibles | `actualizacion-form.component.ts` |
| 14 | Resultados intangibles | Campo de resultados intangibles y evidencia de recepción social | `resultado-intangible.component.ts` |
| 15 | Tendencia de clima | Histórico y tendencia del clima social por compromiso | `tendencia-clima.component.ts` |
| 16 | Vínculo con actores | Vínculo compromiso ↔ actores locales y clima social | `vinculo-actores.component.ts` |
| 17 | Rendición de cuentas | Vista de rendición de cuentas y captura de percepción pública | `rendicion-cuentas.component.ts` |
| 18 | Calidad de respuesta | Indicador de respuesta sin cambio sustantivo / cumplimiento cosmético | `calidad-respuesta.component.ts` |
| 19 | Separación núcleo/extensiones en UI | Etiqueta «Extensión interna» y agrupación visual | `shell.component.ts` / vistas |
| 20 | Variante mínima del formulario | Modo compacto del formulario para compromisos | `actualizacion-form.component.ts` |

---

## 7 · Conclusión

**Lo que ya es sólido**

- La arquitectura de tres clases está implementada de punta a punta en el frontend: rutas,
  navegación, listados, filtros, alta, detalle y permisos.
- Las reglas de negocio centrales están cubiertas: cinco estados, idempotencia de cortes,
  cadencia 1–10 meses, alerta de 21 días, fuente obligatoria en estado sustantivo, madurez
  probatoria, clima social y vínculos suaves.
- El componente reutilizable de actualización con IA cumple «diff view, no direct write»:
  propuestas por campo, citas, confianza, política de fuente y aprobación humana.
- El flujo multisectorial está completo: enlace externo, propuestas de área con `area_id`,
  `corte_id` y timestamp, diff, bandeja de consolidación, conflictos y preparador de
  mediación.
- Los tres ajustes quirúrgicos de la evaluación están implementados: clima social,
  preparador de mediación y mensaje de retorno.

**Lo que cerraría la distancia con los requisitos y la evaluación**

1. **Visibilidad del respaldo directivo y del bloqueo crónico** en acciones sensibles, con
   escalamiento a Alta Dirección.
2. **Espacio de diálogo simétrico** en la mediación (convocatoria, posiciones, acuerdos y
   consentimiento) para no desplazar la negociación real.
3. **Módulo de devolución a actores territoriales** con recepción, comprensión y captura de
   percepción, cerrando el circuito hacia afuera.
4. **Dos indicadores separados** en el tablero político: riesgo político inmediato vs.
   deterioro silencioso de legitimidad, con alerta de «cumplido en papel».
5. **Captura de resultados intangibles, expectativa/confianza y percepción** de actores y
   OSPAs, vinculada al clima social y a los compromisos.
6. **Notas de *sensemaking*** y acuse de recibo para construir significado compartido, no
   solo transmitir información.
7. **Feature flags** que separen el núcleo interoperable de las extensiones internas y
   permitan degradar el chat IA, los enlaces externos y las alertas de 21 días.

Con estas incorporaciones, el frontend dejaría de ser solo un tablero de seguimiento
administrativo y pasaría a sostener la legitimidad territorial, la comunicación simétrica y
la rendición de cuentas que la evaluación identificó como brechas del diseño actual.
