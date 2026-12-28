# Qué falta, pantalla por pantalla

Este documento responde **una sola pregunta**: de todo lo acordado para la interfaz
del sistema AVISA, ¿qué sigue pendiente y en qué pantalla se nota?

**Fecha de corte:** 2026-11-28, **verificado contra el código** (no contra el catálogo).
**Dónde se construye:** la SPA Angular, en `angular/src/app`.
**Dónde se dibuja:** `docs/07_frontend/mockups/`, con su índice en `mockups/index.html`.
**De dónde sale:** del catálogo de 131 items. El detalle completo —hallazgos de base,
capa GIS, contratos de API y discusiones— vive en [`frontend_detalle.md`](frontend_detalle.md).

No se repite lo que ya está hecho. Si una pantalla no aparece en el resumen, no tiene
pendientes de interfaz. Lo cerrado queda en «Ya está» de cada pantalla y, con la
evidencia de archivo y línea, en «Verificación 2026-11-24» de
[`frontend_detalle.md`](frontend_detalle.md).

---

## Cómo se lee

Cada pantalla tiene una tabla con cuatro columnas:

| Columna           | Qué contiene                                                     |
| ----------------- | ---------------------------------------------------------------- |
| `Item`            | Número del catálogo (1–131), para buscar el detalle en el anexo. |
| `Qué falta`       | La pieza concreta que no está en pantalla.                       |
| `Por qué no está` | Uno de los motivos de la tabla siguiente.                        |
| `Mockup`          | Artboard de referencia en `mockups/`, o `—` si no hay dibujo.    |

Los motivos son cinco, y no se mezclan:

| Motivo        | Significa                                                                   |
| ------------- | --------------------------------------------------------------------------- |
| `Implementar` | Está decidido y el dato existe. Sólo falta construir la pantalla.           |
| `Dato`        | Falta una columna, una tabla o una carga. La interfaz no lo puede inventar. |
| `API`         | Falta un endpoint, una regla del servidor o un permiso.                     |
| `Diseño`      | Falta decidir la forma. Por eso se entrega como mockup.                     |
| `Bloqueado`   | Depende de una decisión de producto o de un cambio de permisos.             |

**Regla que no cambia:** el dato ausente se declara, no se estima. Ningún mockup
rellena una celda que la base no pueda sostener.

---

## Mapa del sitio

La barra lateral se genera de `ENLACES_NAV` en
`layouts/shell/shell.component.ts`. Hoy dibuja **28 enlaces visibles en siete
grupos** (29 entradas en `ENLACES_NAV`; sólo «Reporte de actividad» lleva
`oculto: true`). Hay **42 rutas de pantalla con componente** (39 hijas del shell
más `/acceso` y los dos alias públicos del formulario), además de las
redirecciones `/papelera` → `/archivo`, `/**` → `/` y la hija `''` → `/mapa`.
`/directorio/instituciones` ya no es una redirección: carga `InstitucionesPage`.

```
PANORAMA TERRITORIAL
/mapa ······················ Panorama territorial   ← pantalla de entrada
/dashboard ················· Dashboard analítico

PREVENCIÓN
/casos ····················· Casos
  /casos/sin-caso ·········· Demandas sin caso          (fuera del menú)
  /casos/:codigo ··········· Ficha del caso             (fuera del menú)
/alertas ··················· Alertas tempranas
/red-radar ················· Bandeja RED-RADAR
/matriz-conflictividad ····· Matriz de conflictividad
/clima-social ·············· Clima social

INTERVENCIÓN
/reportes ·················· Reporte de actividad      (oculta de la barra)
/directorio/personas ······· Actores (mismo componente que /directorio/actores)
/directorio/organizaciones · Organizaciones
/directorio/instituciones ·· Instituciones
/directorio/autoridades ···· Autoridades y agentes
/directorio/locales ········ Locales
/reuniones ················· Reuniones
/resultados ················ Productos del diálogo

SEGUIMIENTO
/compromisos ··············· Compromisos
/acciones-sensibles ········ Acciones sensibles
/compromisos-multisectoriales · Compromisos multisectoriales
/compromisos/validacion ···· Validación de compromisos

GESTIÓN DE IYC
/documentos ················ Documentos
/extraccion ················ Extracción de mensajes    (soloSiPuedeEditar)
/gobierno-sugerencias ······ Archivo de sugerencias
/exportaciones ············· Plantillas
/anexos ···················· Anexos

MI ESPACIO
/resumen ··················· Resumen operativo
/bandeja ··················· Bandeja de trabajo
/archivo ··················· Archivo                   (soloSiPuedeEliminar)

ADMINISTRACIÓN
/administracion ············ Administración            (soloSiEsAdmin)
/administracion/etl ········ Consola ETL               (soloSiEsAdmin)

FUERA DEL MENÚ
/directorio ················ Portada del directorio
/directorio/actores ········ Matriz completa de actores
/mesas ····················· Mesas de diálogo
/direccion ················· Resumen de Dirección
/busqueda ·················· Búsqueda global
/notificaciones ············ Centro de notificaciones
/ayuda ····················· Ayuda y criterios
/preferencias ·············· Preferencias

PÚBLICAS (sin sesión, fuera del shell)
/formulario-compromisos/:token ······ Formulario público de avance
/formulario-multisectorial/:token ··· Alias del formulario público multisectorial

ACCESO
/acceso ···················· Inicio de sesión
```

Administración, Consola ETL, Extracción de mensajes y Archivo se ocultan sin la
capacidad correspondiente (`soloSiEsAdmin`, `soloSiPuedeEditar` y
`soloSiPuedeEliminar`). «Reporte de actividad» lleva `oculto: true`: ni se borró
su componente ni su ruta, sólo dejó de dibujarse. El shell —cabecera, menú
lateral y el botón «Registrar ▾»— no es una ruta y tiene su propio apartado al
final.

---

## Resumen de pendientes

Sólo las pantallas con algo pendiente. Lo más importante va primero. Los conteos incluyen el
encargo del **2026-11-25** (paridad con la matriz de conflictividad del equipo), cuyo detalle
está en `frontend_detalle.md`.

| Pantalla               | Pendientes | Lo más importante                                                                  |
| ---------------------- | ---------: | ---------------------------------------------------------------------------------- |
| Ficha del caso         |          9 | Riesgo recalculable, contacto de actores y pestañas de reuniones/productos         |
| Transversal (todas)    |          6 | Rango de fechas compartido, descriptor único de formularios y ámbito por subsector |
| Panorama territorial   |          5 | Agrupar puntos, leyenda y tasa regional                                            |
| Perfil territorial     |          6 | Catálogo de artes de pesca; no tiene ruta todavía                                  |
| ETL de tres pestañas   |          6 | Ejecución real, fuentes e historial                                                |
| Casos                  |          5 | Selector de sectorista, franja de hitos en la tarjeta e importador                 |
| Compromisos            |          7 | Validación del punto focal, recarga de la matriz y directorio de usuarios          |
| Documentos             |          3 | Validación por fragmento, versiones y lista blanca por fuente                      |
| Reuniones              |          2 | Registro real de reuniones y banderas                                              |
| Alertas tempranas      |          1 | Envío real por WhatsApp                                                            |
| Resumen operativo      |          2 | Panel de operación OAIPCS y sincronización global                                  |
| Bandeja de trabajo     |          2 | Mapa y resumen de casos; indicador de completitud                                  |
| Clima social           |          1 | Región y carga desde la pantalla                                                   |
| Locales             |          1 | Editar el distrito desde la pantalla                                               |
| Dashboard              |          1 | Aging / antigüedad de los casos                                                    |
| RED-RADAR              |          1 | Conector de señales y «convertir en alerta»                                        |
| Autoridades            |          1 | Universo fuera de PRODUCE y agenda                                                 |
| Archivo de sugerencias |          1 | Registro automático en `agent.run_log` / `lessons_learned`                         |
| Envíos y auditoría     |          1 | Vista de envíos con acuse y auditoría consultable (sin ruta)                       |
| Acceso                 |          1 | Segundo factor                                                                     |
| Preferencias           |          1 | Tamaño de página efectivo y ámbito/avisos en servidor                              |
| Shell                  |          1 | Registrar sin cambiar de pantalla                                                  |

**Sin pendientes de interfaz:** `/casos/sin-caso`, `/reportes`, `/archivo`,
`/directorio`, `/directorio/actores`, `/directorio/organizaciones`,
`/directorio/instituciones`, `/direccion`, `/resultados`, `/notificaciones`, `/busqueda`,
`/ayuda`, `/acciones-sensibles`, `/compromisos-multisectoriales`,
`/formulario-compromisos/:token` y `/formulario-multisectorial/:token`.
En cada una se indica abajo si el hueco es de dato.

Los conteos de esta tabla son del encargo del **2026-11-25** y no se recalculan en
cada ronda: lo que se va cerrando queda como evidencia en «Cierre del 2026-11-28»
y en las secciones de pendientes de abajo, que son la fuente de verdad.

---

## Panorama territorial · `/mapa`

**Mockup:** `panorama-territorial.html` y su segundo estado `mapa-activos-radar-dpa.html`.
Ya están hechos: las tarjetas sin textos de apoyo, «Regiones con al menos un caso»,
«Alcance geográfico», el selector de ámbito, la columna ordenable, la tabla de regiones
bajo el mapa y sus enlaces a Casos (con `region`/`sinregion`, ámbito vigente y
`abiertos=true`); el cajón lateral «Ver casos»; el vocabulario **latente / manifiesto**
en tarjetas y columnas; la tabla de casos priorizados del item 118.

**Rediseño (2026-11-29).** El panorama se reorganizó en torno a cuatro decisiones:

1. **Cabecera de indicadores.** Las tarjetas quedan en este orden: **Casos
   manifiestos · Casos latentes · Regiones afectadas · Casos con riesgo alto**.
   Se eliminó la tarjeta «Sin nivel declarado»: esos casos ya se suman a
   `latentes` en `conteosPorSituacion`, así que una cifra aparte los contaba dos
   veces. «Regiones con al menos un caso» pasó a llamarse **«Regiones afectadas»**.
   Se retiró el bloque de chips de ámbito (`Todos / Norte / Centro / Sur`): el
   ámbito manda desde la cabecera del shell (`?alcance=` + `AlcanceService`).
2. **Mapa.** Dos bloques de igual alto fijo (`min(62vh, 520px)`): mapa y panel
   derecho. La capa de **departamentos** (`territorio.region`) es permanente,
   tenue (`#eef3f8` al 18 %) y suave. Se retiraron el botón «Límites distritales»
   y el bloque «Capas» de debajo del mapa; en su lugar hay **tres botones
   flotantes** dentro del mapa, a la izquierda y bajo el zoom:
   - rojo → coropleta del **riesgo en alertas de los últimos 90 días**;
   - azul → coropleta del **% de casos manifiestos** por región;
   - cuadrícula → panel deslizante con los checks de capas opcionales
     (derechos acuícolas, FONDEPES, desembarcaderos DPA, auditorios, provincias,
     distritos y **ANP · Reservas Nacionales**).
     Las dos coropletas son monocromáticas (rampas roja y azul) y mutuamente
     excluyentes. Al cambiar el **ámbito del shell**, el mapa hace `fitBounds` de
     sus regiones y **resalta sus bordes** (`alcanceUbigeos`); para eso el endpoint
     `GET /v1/territorio?recurso=regiones` ahora expone `properties.alcance`
     (`core.cat_alcances_geograficos.codigo`).
3. **Panel derecho.** La tabla de regiones se sustituyó por
   `<app-panorama-distribucion>`: una barra por **sectorista** con los chips de
   sus regiones (mismo lenguaje que «Casos abiertos»). Los conmutadores cambian
   la variable y la medida: casos → % total · % manifiestos · % riesgo alto;
   alertas del trimestre → % alertas · % alertas con riesgo alto. El conmutador
   **gobierna también la coropleta del mapa** (misma variable y medida). Los
   datos salen de `GET /api/v1/panorama/indicadores`, que ahora entrega
   `sectoristas[].regionesDetalle` (una medida por región del sectorista); si el
   endpoint no responde, el panel cae a distribución por región con los casos
   locales y declara las alertas como ausentes.
4. **Casos priorizados.** Debajo quedan sólo los casos con `core.casos.priorizado`
   (migración 76), no los primeros por riesgo. Para la demo se marcaron a mano
   los cuatro casos abiertos más recientes (`scripts/_priorizar_ultimos_casos_2026-11-29.mjs`).

**Migración 92.** `territorio.region` (25), `territorio.provincia` (196) y
`territorio.anp_reserva_nacional` (42 Reservas Nacionales del SERNANP). Las capas
se sirven como `FeatureCollection` desde `/v1/territorio?recurso=regiones|provincias|anp`.

**Capa distrital (2026-11-24).** El item **128 está hecho** (`migration/47_gis_distritos.sql`

- `scripts/cargar-gis-neon.mjs`, **1 892** filas en `territorio.distrito` con
  `geometry(MultiPolygon,4326)`, centroide `ST_PointOnSurface` y población con procedencia).
  Los items **129 y 131 están hechos en su parte de polígonos**: el mapa pinta los distritos
  reales con coropleta por casos abiertos (relleno por `distritoUbigeo`, nunca por nombre),
  control «Límites distritales» con `aria-pressed`, ficha territorial al pulsar un polígono
  (población con procedencia y tasa por 100 000 con la fórmula escrita) y la columna
  «Casos por 100 000 hab.» dentro de esa ficha. Se retiró el rótulo «sin ubigeo distrital».

**Puntos del KML (2026-11-24).** El item **125 está hecho**: `capas.service.ts` pagina
`GET /api/v1/territorio/capas`, y el mapa dibuja en una capa propia los **13 229 derechos
acuícolas** y las **227 sedes institucionales** con su control de capa.

**Locales por centroide (2026-11-24).** El item **130 está hecho**: la migración
`48_locales_distritos.sql` asignó `distrito_id` a los **27** locales y el mapa los dibuja
en el centroide del distrito, rotulados «distrito» (no «dirección»).

| Item   | Qué falta                                                                                                                       | Por qué no está | Mockup                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------- |
| 27, 53 | Agrupación de puntos y filtro temporal sobre el mapa                                                                            | `Implementar`   | `mapa-activos-radar-dpa.html` |
| 129    | Leyenda de la coropleta y número de casos sin distrito: se calculan (`escalaCoropleta`, `casosSinDistritoTotal`) y no se pintan | `Implementar`   | `mapa-activos-radar-dpa.html` |
| 131    | Columna «Casos por 100 000 hab.» en la tabla de regiones (hoy sólo en la ficha distrital)                                       | `Implementar`   | `mapa-activos-radar-dpa.html` |
| 126    | Símbolo y filtro propios de los 31 desembarcaderos; las redes RADAR no tienen fuente                                            | `Dato`          | `mapa-activos-radar-dpa.html` |
| 127    | Estado de proyecto de cada DPA (etapa, expediente, avance)                                                                      | `Dato`          | `mapa-activos-radar-dpa.html` |

**Lo que cambia el panorama.** La regla de latente/manifiesto ya está ratificada y no
necesita ni columna nueva ni hechos públicos: **latente** = `Diferencia` + `Controversia`;
**manifiesto** = `Conflicto social` + `Crisis social` (Guía §7.5.1). Si el caso no tiene
nivel declarado, la etiqueta no se estima: se declara como «sin nivel».

**Nota de dato.** Los 31 desembarcaderos `DPA - GORE` ya están en el KML con nombre y
distrito, pero entran al mapa como «institucional» y comparten el símbolo de cualquier
sede. Las redes RADAR no tienen fuente cargada: `lib/db/repos/red-radar.ts` es la cola de
triaje de alertas, no la red instalada. La población es **sólo denominador** (tasas por
100 000 habitantes), nunca un peso de riesgo.

---

## Resumen operativo · `/resumen`

**Mockup:** `resumen-operativo.html`.
**Item 110 hecho:** la portada se organiza en las tres etapas de la Guía —**Prevención ·
Gestión · Seguimiento**— mediante `etapas()` en `resumen.page.ts`, cada una con métricas,
notas de ausencia y accesos. Debajo quedan las franjas de alertas por atender y
compromisos vencidos.

| Item | Qué falta                                                                                                                  | Por qué no está | Mockup                   |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------ |
| 85   | Panel de operación OAIPCS: cola de trabajo, carga del equipo y capacidad (superficie de esta ruta)                         | `Implementar`   | `resumen-operativo.html` |
| 46   | «Última sincronización» global: hoy hay hora real de casos y alertas, y «sin dato» en compromisos, documentos y territorio | `Dato`          | —                        |

Las cifras del resumen ya son agregaciones reales. El item 85 **no** se construye aparte:
su lectura de datos vive en `/dashboard` y su superficie de uso es esta ruta.

---

## Bandeja de trabajo · `/bandeja`

**Mockup:** `bandeja-unificada.html`.
Ya están hechos: los KPI, el tablero por columnas (backlog · en curso · en espera · hecho),
la tabla ordenada por vencimiento y el filtro por tipo. **Item 50 hecho:** el movimiento y
la edición de una tarjeta persisten con `PATCH /api/v1/bandeja/{entidadTipo}/{entidadId}`
(columnas, asignación, responsable, fecha límite, posposición con motivo y orden), y cada
campo deja un evento en `core.tablero_tarjeta_evento`.

| Item    | Qué falta                                                                                                                                  | Por qué no está | Mockup                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ------------------------ |
| 111     | Completar el tablero con mapa y resumen de casos (las columnas, los KPI y la matriz ya están)                                              | `Implementar`   | `bandeja-unificada.html` |
| 68 · X4 | Traer aquí el indicador de completitud del expediente: `expediente-completitud.component.ts` existe y no está montado en ninguna plantilla | `API`           | —                        |

La cola ordena **la primera página de cada fuente** (5 filas por fuente): la API no tiene
un listado único ordenado en servidor, y la pantalla lo declara. Los contadores y el SLA se
calculan desde esos datos.

---

## Casos · `/casos`

**Mockup:** `casos-tarjetas.html` y `casos_detalle_en_ventana_emergente_ajustes_22_nov.html`.
Ya están hechos: el desplegable de estado con conteos, el de **Nivel de conflictividad**,
el formato tarjetas/tabla, la búsqueda avanzada, las tarjetas a dos líneas, el filtro de
**Naturaleza**, la vista previa del caso, la vitrina de **duplicados** (`GET /v1/cases/duplicados`
y descarte de candidatos) y Archivar/Reabrir (item 37).

| Item      | Qué falta                                                                        | Por qué no está | Mockup                            |
| --------- | -------------------------------------------------------------------------------- | --------------- | --------------------------------- |
| 71        | Vincular el duplicado al registro existente (el aviso y el descarte ya están)    | `API`           | —                                 |
| — (nuevo) | **Matriz de demandas–intervenciones** por caso: exportación XLSX de cuatro hojas | `API`           | `matriz-conflictividad-caso.html` |
| — (nuevo) | Importación de la matriz del equipo: hoy sólo hay previsualización por CSV       | `API` + `Dato`  | `matriz-conflictividad-caso.html` |

**Matriz del equipo (lo nuevo).** La matriz está montada dentro de `/compromisos`
(`<app-matriz-equipo />`), no en la ficha. Exporta **CSV** (`/v1/matriz/export` y
`/v1/matriz/mapeo`) e importa en dos tiempos: `POST /v1/matriz/previsualizar` valida y
calcula el plan; la aplicación definitiva la ejecuta
`scripts/matriz/importar_matriz.py --apply --confirmar`. El XLSX de cuatro hojas
(`Casos`, `Compromisos`, `Nudos`, `Sin datos`) sigue decidido y **no** implementado:
`app/api/v1/matriz/csv.ts` declara que no hay parser XLSX.

**Import: bloqueante estructural, con salida decidida.** El importador exigía `tematica_equipo`
en casos y compromisos, y la migración 41 dice expresamente que no se añade; por eso `--apply`
se negaba a escribir. El encargo del **2026-11-25** resuelve la contradicción sin crear esa
columna: en el Excel la columna M es **por fila, y en esa hoja cada fila con demanda es una
demanda**, así que su temática va a `core.demandas.tematica_id` (normalizando la errata
«Ordenanamiento»). La temática del compromiso se **hereda de su demanda** (`compromisos.tematica_id`).
El cambio de código sigue pendiente. **No hace falta ningún cambio de esquema**: la columna ya existe y el importador puede escribir en ella.

**Lo que el export no puede rellenar es contenido.** El Excel del equipo trae 23 demandas,
56 compromisos y 111 hitos; AVISA tiene **325 demandas** (de otra fuente, `DEM-2026-XXXX`),
**8 compromisos** y **12 hitos**, y esos 8 están en **3 casos**. El **3P** está en
`core.demandas` y **no** en el Excel; las **capacidades 1–5** y la postura por actor siguen
sin columna.

**Naturaleza del caso.** `casos.naturaleza_id` (migración 40) existe y se siembra, pero desde
el 2026-11-26 **no se filtra ni se muestra en el listado**: el control y la columna se
retiraron. Sigue siendo un campo del modelo y del formulario de alta.

**Encargo del 2026-11-25 · paridad con la matriz del equipo.** No requiere cambios de esquema: todo se resuelve con columnas que ya existen. Lo decidido y cerrado:

| Decisión                                                | Efecto en la pantalla                                                                                                                                                                                             |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| «Unidad responsable» pasa a **«Sectorista»**            | Se mostrará desde `casos.punto_focal_usuario_id`, que ya guarda a los sectoristas. `unidad_responsable_id` es una **unidad orgánica** (`cat_unidades_organicas`) y deja de competir con la persona en el listado. |
| **No se usa «Prioridad de atención»**                   | Sólo el **Nivel de riesgo** (Bajo/Medio/Alto). `casos.prioridad_id` queda en desuso, sin borrarse.                                                                                                                |
| **Descripción del riesgo actual** + **Nivel de riesgo** | Textarea y select en la misma fila, en alta, edición y expediente.                                                                                                                                                |
| **Temática obligatoria por demanda**                    | Select en alta y edición de demanda; la API responde `422` sin ella; columna «Temática» en el expediente; las antiguas se leen como «Sin temática».                                                               |
| **Compromiso → demanda**                                | Select «Demanda que atiende» obligatorio en registros nuevos; columna «Compromisos» en la tabla de demandas del expediente.                                                                                       |

**Entregado el 2026-11-26 (interfaz + API, sin tocar la base).** La barra quedó en **Buscar
palabra clave · Nivel de riesgo (chips) · Región · Sectorista · switch Abiertos/Archivados ·
Búsqueda avanzada** (esta última discreta). «Nivel de conflicto» y «Resueltos» pasaron a la
búsqueda avanzada; se retiraron «Prioridad de atención», «Naturaleza» y «Unidad responsable»
(columna y filtro). El listado abre ordenado por **riesgo** y los **archivados van al fondo**
(`sort=risk`, resuelto en el servidor). El caso archivado muestra **Riesgo: Inactivo** en tabla,
tarjeta y vista previa. El alta de caso ganó **Descripción del riesgo actual** junto al **Nivel
de riesgo**, con los campos sin recuadro.

**Sectorista.** La API lo expone como `sectorista` / `sectoristaUsuarioId`, derivado de
`core.casos.punto_focal_usuario_id`. Hay columna, filtro (`sectorista`), línea en la tarjeta y
campo en la ficha.

**Pendiente.** El **selector** de sectorista en alta/edición necesita un directorio de usuarios
legible sin rol de administrador (hoy sólo existe `/v1/admin/usuarios`); y la franja de hitos en
la tarjeta, que exige un resumen de hitos en el listado. El importador todavía no carga las
columnas C, D, I ni M.

**Nota de diseño.** `/matriz-conflictividad` **no** es esta matriz: es el listado del
Anexo 15 con detalle lateral, hoja imprimible y CSV.

---

## Ficha del caso · `/casos/:codigo`

**Mockup:** `ficha-pestanas.html` y `ficha-reportes-monitoreo-documentos.html`.
Ya están hechos: la retirada de «Próximo paso», «Ruta de atención» y «Demandas» de
relaciones; el expediente de cuatro piezas; «Guardar PDF» para el perfil no administrador;
el riel de relaciones; la tabla de actores con exportación local; la edición por campo con
Cancelar/Guardar (item 18); Archivar/Reabrir (item 37); el **alta y la desvinculación de
actores** (`POST` / `DELETE /v1/cases/{codigo}/actores`, item 40); la pestaña
**Historial / Auditoría**; el enlace de **análisis de caso** (Canva) separado de los
documentos; y la **exportación de actores** en CSV y «Copiar para WhatsApp» (items 98/99).

| Item   | Qué falta                                                                                                                                                                                                  | Por qué no está | Mockup                                     |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------ |
| 11     | Acción para recalcular el nivel de riesgo desde la ficha                                                                                                                                                   | `API`           | —                                          |
| 12     | **Apellidos** y **nombres** separados (la API devuelve `null`) y teléfono del actor en la ficha                                                                                                            | `Dato`          | —                                          |
| 15     | Categoría **AT / RR / PAR** en las alertas vinculadas (no existe columna)                                                                                                                                  | `Dato`          | —                                          |
| 16     | Que la sección Compromisos traiga la **clasificación** (progresivo/parcial, operativo o condicionado): el esquema y la columna existen, pero `GET /v1/cases` no la selecciona y hoy muestra «Sin declarar» | `API`           | `ficha-pestanas.html`                      |
| 41     | Pestañas **Reuniones** y **Productos/Envíos**; en Reuniones, las 4 marcas y las reuniones sin caso (Historial ya está)                                                                                     | `API`           | `ficha-pestanas.html`                      |
| 97     | Autor en los documentos del caso (`documentos.autor_texto` existe y el export lo usa; la ficha no lo trae)                                                                                                 | `API`           | `ficha-pestanas.html`                      |
| 98, 99 | Exportación **PDF** de actores y que organización y teléfono lleguen por API (CSV y WhatsApp ya están)                                                                                                     | `Dato`          | `ficha-pestanas.html`                      |
| 103    | Bloques **Reportes de monitoreo** y **Documentos del caso** (PRODUCE y normativa)                                                                                                                          | `Diseño`        | `ficha-reportes-monitoreo-documentos.html` |

**Cambios del 2026-11-26 (interfaz + API).** El interruptor «Activar la edición» pasó a un
botón visible **«Modificar»**, con el mismo control de permisos. El caso **archivado** muestra
`Nivel de riesgo: Inactivo`. La desvinculación de un actor ya no pide motivo: es una
confirmación directa, y el servidor ya acepta el `DELETE` sin `motivo` y **no devuelve** los
actores desvinculados (el filtro se movió de cliente a servidor). Se añadió la **Descripción
del riesgo actual** junto al **Nivel de riesgo** en datos generales.

**Demandas del expediente.** La tabla lleva **«Temática»** por demanda (las antiguas se leen
«Sin temática») y **«Compromisos»**, con los códigos `_COMP00#` enlazados a `/compromisos?q=`.
El alta y la edición de una demanda exigen **Temática**: la API responde `422
TEMATICA_REQUERIDA` y el formulario lo muestra.

**Se retiraron del expediente** «Nudos de la semana», «Matriz demandas – intervenciones» y el
bloque «Hitos del caso»: los hitos siguen viviendo donde corresponde, en **Compromisos**.

**Pendiente.** El directorio de usuarios legible por todos los roles (para elegir sectorista
en el alta) y el código de la demanda en el detalle del caso, que hoy no se envía: el selector
de compromisos rotula con el texto de la demanda.

**Lo que ya está y no se toca.** La ventana emergente de la tarjeta, el mapa de actores
como tabla, la exportación local, el alta/desvinculación de actores y el historial
funcionan.

**Nudos.** El backend sigue existiendo (`GET /v1/cases/{codigo}/nudos`, con semana,
descripción, seguimiento, estado y autor) y las tablas tienen 0 filas, pero la **sección se
retiró de la ficha el 2026-11-26** por decisión de producto. No se borró el endpoint.

---

## Demandas sin caso · `/casos/sin-caso`

Sin pendientes de interfaz. La vista existe y sigue viva en su ruta propia; el acceso se
retiró de la barra de Casos a propósito (X5).

**Nota de dato.** Las cifras dependen del entorno. La **base local reparada** queda en
**202 con caso · 123 sin caso** tras la migración 54. La consulta de verificación contra
**Neon** devolvió **200 con caso · 107 sin caso**. Ocultar el hueco no lo cierra: vincular
las demandas es una decisión de OAIPCS, no una pantalla.

---

## Alertas tempranas · `/alertas`

**Mockup:** `alertas-operativas.html`.
Ya están hechos los filtros por código, prioridad, estado, riesgo y «Sin caso asignado»,
los anchos de columna, la prioridad con plazo, la exportación por perfil, los controles de
revisión del item 23 (confirmación al aprobar, deshacer y visibilidad de la derivación),
la columna **Acciones** con Aprobar · Solicitar modificación · Anular (item 105) y el
**archivo con motivo**, distinto de anular (`POST /v1/alerts/{id}/archivar`, con
desarchivar).

| Item | Qué falta                                                                              | Por qué no está | Mockup                    |
| ---- | -------------------------------------------------------------------------------------- | --------------- | ------------------------- |
| 105  | Envío real por WhatsApp: hoy «Enviar por WhatsApp» sólo copia el texto al portapapeles | `API`           | `alertas-operativas.html` |

**Cerrado el 2026-11-28 (ítem 38).** Motivo de descarte y búsqueda de duplicados:
`core.alerta_triaje` se escribe con `PATCH /v1/red-radar/{id}/triaje` (uuid o
código), la lista y la ficha exponen `triajeEstado`, `motivoDescarte` y
`duplicadaDeCodigo`, y `GET /v1/alerts/duplicados` sugiere candidatas por título
y distrito. **No** se persiste «no es duplicado» (falta tabla). La conciliación
con el documento original sigue abierta: es un pendiente de **dato** (los
adjuntos están, el vínculo documento↔alerta no).

**Nota de archivo.** `archivado_en`/`motivo_archivo` existen en `core.alertas_tempranas`:
archivar no es anular, y la pantalla ya los separa.

---

## Clima social · `/clima-social`

Reporte mensual de clima social por período y región, con autor y archivo.
Ruta viva con componente real (`ClimaSocialPage`); mockup por dibujar.

| Item | Qué falta                                                                                                                     | Por qué no está | Mockup |
| ---- | ----------------------------------------------------------------------------------------------------------------------------- | --------------- | ------ |
| 116  | Campo **región** y carga del reporte desde la pantalla: la página ya lee los documentos `clima_social_general` / `focalizado` | `Dato`          | —      |

**Nota de dato.** Los reportes existen (7 generales y 6 focalizados, cargados por el
pipeline) y la pantalla los lista con mes, fecha, tipo, responsable, código y validación.
Lo que falta es región y la carga dedicada.

---

## Reuniones · `/reuniones`

Ruta viva, pero **no es el registro de reuniones**: `ReunionesPage` es un compositor de
mensajes (WhatsApp, correo, `POST /v1/mensajes/correo`) que declara «Sin reuniones
registradas». No hay endpoint de alta de reunión y la lectura sólo existe por
`GET /v1/resultados/reuniones`.

| Item           | Qué falta                                                                                                                 | Por qué no está | Mockup                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------------ |
| 72–74, 77, 117 | Registro de reuniones con banderas (asistencia, AM, relatoría, publicación), reuniones sin caso y editor de ayuda memoria | `API`           | `reuniones-ayuda-memoria.html` |
| — (nuevo)      | Archivar reuniones sin caso, con motivo, distinto de anular                                                               | `Implementar`   | —                              |

**Nota de esquema.** Las cuatro banderas están en `migration/42_reuniones_sin_caso.sql`,
cuyo encabezado la marca como **propuesta, no ejecutada**; el archivo de reuniones está en
`migration/44_decisiones_2026_11_24.sql`. Ni las banderas ni el archivo tienen endpoint ni
pantalla: `/v1/resultados/reuniones` es sólo el listado para elegir a qué reunión cargar la
asistencia.

---

## Resultados · `/resultados`

Documentos que cierran la intervención: actas de acuerdo, ayudas memoria por temática y
relatoría de las reuniones. Ruta viva con componente real (`ResultadosPage`).

**Ya está:** cuatro pestañas (acta, ayuda memoria, relatoría, reporte de actividad), lectura
de `/v1/documents`, listas de asistencia y enlace a `/documentos`.
**Nota:** «Procesar con IA» es un aviso simulado (`setTimeout`), no una llamada real.

---

## Compromisos · `/compromisos`

**Mockup:** — (comparte el patrón de `alertas-operativas.html`); el panel del compromiso ya está.
Ya están hechos el calendario, el alta desde la lista, el estado calculado, la anulación con
motivo, la clasificación **formal / verbal**, los adjuntos como archivos, el **historial por
compromiso** (`GET /v1/commitments/{id}/historial` con notas) y la dimensión **«asumido por
el Señor Ministro»** separada de la unidad responsable (item 123).

| Item      | Qué falta                                                                                           | Por qué no está | Mockup |
| --------- | --------------------------------------------------------------------------------------------------- | --------------- | ------ |
| 24        | Recordatorios y el **aviso cuando no hay hito**: `avisoSinVencimiento` se calcula y no se renderiza | `Implementar`   | —      |
| 39        | Recordatorios por compromiso (el historial ya está)                                                 | `API`           | —      |
| — (nuevo) | Historial de **nudos críticos** del compromiso: hoy los nudos viven en la ficha del caso, no aquí   | `Implementar`   | —      |

**Encargo del 2026-11-25 · verificación e hitos.** No requiere cambios de esquema: punto focal,
vencimiento y fecha real ya tienen columna. Sólo la validación del punto focal carece de
dónde guardarse y queda **fuera de esta entrega**. Lo decidido y cerrado:

| Decisión                                            | Efecto en la pantalla                                                                                                                                     |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Punto focal**                                     | Campo que sugiere usuarios y acepta texto libre; visible en tabla y panel. Ya existía en el esquema, no se usaba.                                         |
| **Fecha real del hito**                             | Campo nuevo en «Nuevo hito»; obligatorio al pasar el hito a **Cumplido** (por defecto, hoy).                                                              |
| **Validación del punto focal**                      | Botón «Marcar validado por el punto focal» y filtro **Sin validar**. Columnas nuevas en `compromisos`, `medios` y `adjunto`.                              |
| **Medios de verificación**                          | Etiqueta «Medios de verificación» (no «Evidencia (URI)»); se cargan del Excel como evidencia del compromiso.                                              |
| **Vencimiento calculado**                           | Si no hay vencimiento manual, se usa la fecha planificada del último hito abierto, con el semáforo que ya calcula la vista de las migraciones 44 y 45.    |
| **Términos técnicos ocultos**                       | Se retiran «Origen del dato: AVISA_HISTORICO», «Clasificación: 2», «Criterios SMART (JSON)», «Evidencia (URI)», «lista blanca de la API» y «baja lógica». |
| **Franja de hitos y una sola línea de indicadores** | Un punto de color por hito, en orden de fecha, repetido en cada fila; los indicadores pasan de tres tarjetas a una línea que filtra la tabla.             |

**Sobre el contador «En proceso».** El cliente envía el valor correcto (`En proceso`, con
espacio) y la API lo resuelve con `core.normalizar_ref`, que elimina espacios y guiones bajos:
`En proceso` y `En_proceso` producen la misma clave. El catálogo vivo usa `En proceso` (id 2).
El «—» solo aparece si la consulta falla o mientras carga; ya no se pinta como si fuera un
valor sin dato.

**Entregado el 2026-11-26.** Los indicadores pasaron a **una sola línea** con cifras
pulsables (compromisos, cumplidos, en proceso, vencidos); la tabla lleva la **franja de hitos**
con color por estado y anillo rojo si están vencidos; el vencimiento usa la fecha efectiva
calculada con su semáforo; la etiqueta es **«Medios de verificación»**; se ocultaron los
términos técnicos y los criterios SMART se leen como `clave: valor`; y «Registrar compromiso»
quedó sin recuadros por campo.

**Demanda, punto focal y fecha real.** El alta de compromiso pide **«Demanda que atiende»** con
las demandas del caso (`GET /v1/cases/{codigo}`), obligatoria cuando el caso tiene demandas; el
panel muestra la demanda y el punto focal. El compromiso hereda la **temática de su demanda**.
El campo **punto focal** sugiere usuarios y acepta texto libre, excluyentes. «Nuevo hito» gana
**Fecha real**, obligatoria cuando el estado es **Cumplido** (la API responde `422
FECHA_REAL_REQUERIDA`).

**Pendiente.** El typeahead de punto focal sólo sugiere usuarios a quien es administrador,
porque el único directorio es `/v1/admin/usuarios`: el resto usa texto libre. «Sin hitos» y
«Sin validar» siguen sin filtro en el servidor. La **validación del punto focal (B3)** queda
fuera: exigiría columnas nuevas. La columna «Demanda» no se puso en la tabla para no
degradar la lectura; vive en el panel.

**Nota de dato.** El calendario se pinta vacío porque los 8 compromisos no tienen
`fecha_vencimiento` y el único hito con fecha está cumplido. Es un hueco de carga, no de
vista.

**Añadido el 2026-11-28.** La **institución del área responsable** se ve en el listado y en el
panel: el repositorio une `core.entidades` por la unidad y expone `institucionSiglas` /
`institucionNombre`. Se agregó la **franja de estadísticas** (`compromisos-franja.component`)
alimentada por `GET /v1/commitments/estadisticas` —total, cumplidos, en proceso, vencidos y
ranking de oficinas con su % de cumplimiento—. En el expediente, el bloque **cambió de lugar**:
va justo después de _Demandas_, antes de _Alertas vinculadas_.

> Conviven **dos franjas de indicadores**: la del listado (sensible a los filtros) y esta de
> universo. Es deliberado para no perder el conteo filtrado, pero el solapamiento con la
> pestaña **Estadísticas** y con `app-compromisos-graficos` conviene consolidarlo.

**Seguimiento de tres clases (migración 114).** `/compromisos` es la vista de la clase
`compromiso` y añade los filtros `estadoSeguimiento`, `climaSocial`,
`madurezProbatoria`, `alertaActualizacion`, `mesaId`, `area`, `vinculo` y
`vinculoId`; las columnas/insignias de estado de seguimiento (5), clima, alerta de
cadencia, última actualización y fuente; y la pestaña **Tablero político**
(`clase=all`, visible para `alta_direccion`, `direccion_oaipcs`, `sectorista` y
`administrador`; solo lectura para `alta_direccion`). El panel de detalle integra el
formulario reutilizable y los paneles de hitos, historial, vínculos, IA y mensaje de
retorno.

---

## Acciones sensibles · `/acciones-sensibles`

Vista de la clase `accion_sensible` (migración 114). Inbox con filtros por texto,
área, estado de seguimiento (5), clima social, madurez probatoria, alerta de
actualización y priorizado. Cada fila muestra código, título, área, estado,
madurez, clima, última actualización, días sin movimiento, insignia de alerta de
cadencia (21 días) y vínculos.

Panel de detalle con pestañas: **Actualización** (formulario reutilizable con hitos,
madurez, clima, cadencia 21 días, fuente opcional y política de fuente explícita),
**Hitos** (gestión completa y línea de tiempo de estados), **Historial** (cortes de
`compromiso_actualizaciones`), **IA** (chat opcional con propuestas en diff; insignia
«Sin respaldo documental» cuando no hay evidencia), **Vínculos**
(`deriva_de`/`vinculado_a`) y **Mensaje de retorno**.

Componentes: `features/seguimiento/acciones-sensibles.page.ts`,
`actualizacion-form.component.ts`, `hitos-panel.component.ts`,
`ia-chat.component.ts`, `diff-view.component.ts`, `vinculos-panel.component.ts`,
`mensaje-retorno.component.ts`, `clima-social-selector.component.ts`,
`madurez-probatoria.component.ts` y `alerta-actualizacion.component.ts`.

---

## Compromisos multisectoriales · `/compromisos-multisectoriales`

Vista de la clase `multisectorial` (migración 114). Listado agrupado por
mesa/espacio (`core.mesas_dialogo`) con filtros por mesa, área, estado de
seguimiento, clima social, alerta de actualización y conflicto abierto.

Panel de detalle con pestañas: **Resumen**, **Propuestas** (bandeja con área,
fecha, `corteId`, `diff`, estado y conflicto; botones «Consolidar» y «Rechazar»),
**Conflictos** (preparador de mediación: discrepancias, intereses/restricciones por
área, 2–3 preguntas y síntesis en diff), **Cortes**, **Enlace externo** (crear,
copiar URL, ver expiración/alcance/área, revocar con `activo=false`), **Vínculos**
y **Mensaje de retorno**.

Componentes: `features/seguimiento/multisectoriales.page.ts`,
`mediacion-panel.component.ts`, `actualizacion-form.component.ts`,
`diff-view.component.ts`, `ia-chat.component.ts`, `mensaje-retorno.component.ts` y
`vinculos-panel.component.ts`.

---

## Formulario público multisectorial · `/formulario-compromisos/:token` y `/formulario-multisectorial/:token`

`features/compromisos/formulario-publico.page.ts` se reutiliza en ambos alias, fuera
del shell y sin sesión: el token es la única credencial. Al cargar,
`GET /v1/formularios/compromisos/{token}` devuelve `clase`, `tipo`, `mesa`, `area`,
`camposPermitidos` y los compromisos del alcance con su información previa. Si
`tipo='multisectorial'` (o `permitePropuestas=true`), el `POST` registra propuestas
en `core.compromiso_propuestas` con `diff` y detección de conflictos, sin escribir el
canónico; si `tipo='avance'`, conserva el flujo histórico de reportes de hitos.

---

## Componentes reutilizables de seguimiento

En `features/seguimiento/`:

| Archivo | Responsabilidad |
| --- | --- |
| `seguimiento.mapeo.ts` | Tipos y mapeos de `clase`, `estadoSeguimiento`, `climaSocial`, `madurezProbatoria`, `alertaActualizacion`, `diff`, `propuesta`, `conflicto`, `vinculo`, `iaPropuesta`. |
| `seguimiento.service.ts` | Cliente HTTP de los endpoints nuevos (`/v1/commitments/{id}/...`). |
| `actualizacion-form.component.ts` | Formulario reutilizable de actualización con campos por clase, fuente, cadencia, clima, madurez, hitos, vínculos, IA, diff, mediación y mensaje de retorno. |
| `diff-view.component.ts` | Renderiza antes/después por campo y línea; citas y fragmentos. |
| `ia-chat.component.ts` | Chat opcional: fuentes, instrucción, propuestas en diff y aprobación por campo. |
| `mediacion-panel.component.ts` | Preparador de mediación: discrepancias, intereses/restricciones por área, 2–3 preguntas y síntesis en diff. |
| `mensaje-retorno.component.ts` | Redacta, copia y envía el mensaje de retorno (reutiliza `POST /v1/mensajes/correo`). |
| `clima-social-selector.component.ts` | Selector `alineado` / `tension_latente` / `cuestionado` + nota. |
| `madurez-probatoria.component.ts` | Insignia/selector `verbal` / `borrador` / `con_evidencia`. |
| `alerta-actualizacion.component.ts` | Insignia de cadencia y alerta de 21 días. |
| `vinculos-panel.component.ts` | Lista, alta y baja de vínculos `deriva_de`/`vinculado_a`. |
| `hitos-panel.component.ts` | Gestión de hitos y línea de tiempo de estados. |
| `tablero-politico.component.ts` | Tablero político de compromisos y escalamientos (solo lectura). |

---

## Documentos · `/documentos`

**Mockup:** `etl-tres-pestanas.html` (la extracción comparte pantalla con la ETL).
Ya están hechos los botones Validar/Rechazar con confirmación, el alta de la ficha del
documento, el **hash SHA-256** visible, la **reextracción** (`POST /v1/documents/{id}/extraccion`),
las **versiones** (`GET /v1/documents/{id}/versiones`) y el **OCR** por servicio externo.

| Item | Qué falta                                                                                                | Por qué no está | Mockup |
| ---- | -------------------------------------------------------------------------------------------------------- | --------------- | ------ |
| 26   | Validación **por fragmento**: hoy es por documento; la reextracción y las versiones ya están             | `API`           | —      |
| 61   | Página/offset por fragmento en la tabla propia: sólo existen en la capa legacy `kag.documento_fragmento` | `Dato`          | —      |
| 62   | Lista blanca **por fuente** (hoy es por tipo de archivo) y reejecución versionada del pipeline           | `API`           | —      |

---

## Reporte de actividad · `/reportes`

Sin pendientes de interfaz. La pantalla lista y filtra los reportes registrados
(`analytics.vw_anexo_17_registro_reportes`) en dos pestañas: actividad e informe oficial.

---

## Archivo · `/archivo`

Sin pendientes. Lista los registros anulados con su fecha y permite restaurar.
`/papelera` redirige a `/archivo`.

---

## Directorio · `/directorio`

Sin pendientes. La portada con tarjetas por matriz ya está hecha (item 108), con tres
accesos: Actores, Organizaciones y Locales. Autoridades se abre desde el menú, no desde la
portada.

---

## Actores · `/directorio/actores`

**Mockup:** `directorio-crud.html`.
Ya están hechos la lista temporal entre filtros, el padrón de asistencia en CSV, la edición
de atributos públicos, la búsqueda por territorio, el detalle en panel lateral, el **alta**
(`POST /v1/actors`), la **captura y edición de PII bajo demanda con motivo auditado**
(`GET /v1/actors/{uid}/pii`), la **fusión de duplicados** (`POST …/fusion`) y la **baja
lógica con restauración** (`POST …/baja` y `…/restaurar`). También el registro con o sin
DNI, la membresía OSPA y el contacto opcional (items 44 y 45).

Sin pendientes de interfaz.

La columna «Organización» ya no se limita al ancla (`organizacion_ancla_uid`): pide
las membresías vigentes de la página entera con `GET /v1/actors/membresias?actorIds=…`
(una sola petición, como `/v1/media` con `entidadIds`) y lista todas las organizaciones
a las que pertenece cada persona, con su cargo. El panel lateral repite esa lista bajo
«Organizaciones a las que pertenece»; si no hay vínculo vigente se cae al ancla o se
declara «sin dato».

La vista admite el filtro `organizacion=<uid>`: cuando llega desde el botón de
organizaciones, un banner «Actores de <organización>» permite quitarlo. El identificador
es lo que filtra; el nombre sólo es la etiqueta de pantalla.

El enlace del menú «Actores» abre `/directorio/personas` (mismo componente, filtro fijo de
personas); `/directorio/actores` es la matriz completa fuera del menú.

**Otra pieza.** El cruce de actores por región y arte de pesca (item 120) y el maestro de
caletas (item 121) dependen del catálogo de artes: ver «Perfil territorial».

---

## Organizaciones · `/directorio/organizaciones`

Sin pendientes de interfaz.

Cada fila y el panel lateral ofrecen «Ver actores», que abre `/directorio/personas`
filtrado por esa organización (`organizacion=<uid>`); el identificador filtra y el
nombre viaja sólo como etiqueta de pantalla.

**Nota de dato.** 119 de 224 organizaciones tienen región; las 105 restantes están
declaradas y no se estiman.

---

## Instituciones · `/directorio/instituciones`

Sin pendientes: la ruta es un **alias** que redirige a `/directorio/organizaciones`, porque
el vocabulario «instituciones» ya no se usa en la interfaz. `instituciones.page.ts` quedó sin
enlace y se conserva sólo como referencia histórica.

---

## Auditorios · `/directorio/locales`

**Mockup:** `directorio-crud.html`.
Los 27 locales tienen aforo y contacto (23 de 27), **27 de 27 tienen `distrito_id`** desde
`migration/48_locales_distritos.sql`. En la navegación el nombre es «Locales»; la página
todavía titula «Locales».

**Mapa (2026-11-28).** Sin coordenadas: cada local se ubica por su **dirección de texto**.
El panel embebe un mapa de Google a nivel de calle
(`maps.google.com/maps?q=<dirección>&z=17&output=embed`) bajo la nota «Vista aproximada por
dirección», y añade un enlace a **Google Maps** para abrirlo fuera. El `app-mapa-local`
(Leaflet) se retiró **sólo** de ese bloque; el componente sigue en `shared/ui` porque lo usa
el panorama territorial. La consulta y los enlaces se arman en `local.mapeo.ts`
(`consultaMapa`, `enlaceGoogleMaps`, `enlaceMapaIncorporado`, `etiquetaMapa`).

| Item | Qué falta                                                             | Por qué no está | Mockup                 |
| ---- | --------------------------------------------------------------------- | --------------- | ---------------------- |
| 115  | Editar el distrito desde la pantalla: la API de locales es sólo `GET` | `API`           | `directorio-crud.html` |

**Pendiente de dato:** coordenadas reales por local (lat/long). Hoy la vista es aproximada
por dirección; no hay columna que las guarde ni decisión de cargarlas.

---

## Resumen de Dirección · `/direccion`

**Ya está:** el desglose por prioridad, riesgo y región, con cada fila enlazada al listado
filtrado, y las **variantes** del módulo (nacional, región y subsector) del item 52.

La **temática** no se muestra en ninguna vista (regla X7), tampoco en la ficha del caso.

---

## Dashboard analítico · `/dashboard`

**Mockup:** `dashboard-analitico.html`.
**Item 51 hecho:** la pantalla es real (`features/dashboard/`) y consume
`GET /v1/analitica` y `/v1/analitica/export`: KPIs de las siete entidades, series de
volumen, mezcla por nivel, actividad diaria y por usuario, resolución, filtros por región,
subsector, fechas y granularidad, y descarga CSV.

| Item | Qué falta                                                                              | Por qué no está | Mockup                     |
| ---- | -------------------------------------------------------------------------------------- | --------------- | -------------------------- |
| 57   | **Aging / antigüedad** de los casos (las series temporales y la zona horaria ya están) | `Dato`          | `dashboard-analitico.html` |

---

## Bandeja RED-RADAR · `/red-radar`

**Mockup:** `bandeja-red-radar.html`.
**Real y con escritura:** cola con chips por estado, filtros, tabla, panel de detalle y
**triaje** (`PATCH /v1/red-radar/{id}/triaje`): confirmar, descartar con motivo, marcar
duplicada y devolver a pendiente. La pantalla declara que no existe conector RED-RADAR ni
tabla de señales: opera sobre `core.alerta_triaje`.

| Item | Qué falta                                                                           | Por qué no está | Mockup                   |
| ---- | ----------------------------------------------------------------------------------- | --------------- | ------------------------ |
| 76   | Conector de señales y «convertir en alerta»: hoy la cola triasea alertas existentes | `Dato`          | `bandeja-red-radar.html` |

---

## Matriz de conflictividad · `/matriz-conflictividad`

**Mockup:** `anexo-15-matriz-conflictividad.html`.
Es el **Anexo 15** como pantalla: tabla de 17 columnas, resumen latente/manifiesto, filtros,
paginación, detalle lateral, hoja imprimible y exportación CSV
(`GET /v1/conflictividad[/export]`). Sin pendientes de interfaz.

No confundir con la **matriz del equipo** (demandas–intervenciones por caso), que vive en
`/compromisos` y sigue necesitando XLSX e importación definitiva: ver «Casos».

---

## Archivo de sugerencias · `/gobierno-sugerencias`

**Mockup:** `gobierno-sugerencias.html`.
**Real y con escritura:** KPIs de decisiones (tasa de aceptación y tiempo medio), bandeja de
sugerencias con filtros, detalle con confianza y diff, alta y edición, cambio de estado con
nota, asignación y exportación CSV/PDF sobre `core.sugerencia`. Por diseño, el sistema
nunca aplica una sugerencia.

| Item | Qué falta                                                                                                                  | Por qué no está | Mockup                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | --------------- | --------------------------- |
| 87   | Registro automático en `agent.run_log`, `feedback_log` y `lessons_learned`: hoy el registro es manual en `core.sugerencia` | `Dato`          | `gobierno-sugerencias.html` |

---

## Exportaciones · `/exportaciones`

Ruta real sin mockup propio: galería de anexos con disponibilidad, número de registros y
campos faltantes, formatos HTML/PDF/XLSX/JSON, rango de fechas y código, vista previa en
iframe y descarga (`GET /v1/export/anexos` y `/v1/export/anexo-14|15`). Sin pendientes de
interfaz; los anexos que faltan son de generación (items 75 y 86).

---

## Administración · `/administracion`

Ruta real, sólo para `administrador`: resumen y cinco pestañas —usuarios y roles, catálogos,
lista blanca, configuración y migraciones— con `GET/POST/PATCH/PUT/DELETE` sobre
`/v1/admin/*`. Nunca expone `clave_hash`; los cambios se auditan. **Item 56 cubierto** en su
superficie de catálogos, unidades, roles, parámetros y usuarios.

---

## Consola ETL · `/administracion/etl`

**Mockup:** `etl-tres-pestanas.html`.
Tres pestañas reales —Extracción, Fuentes de integración e Historial de ejecuciones— sobre
`GET /v1/etl/resumen` y `/v1/etl/ejecuciones`. Es una consola de **diagnóstico**: «Analizar»,
«Agregar propuesta», «Editar/Suspender fuente» y «Reejecutar» están deshabilitados con el
motivo escrito.

| Item   | Qué falta                                                             | Por qué no está | Mockup                   |
| ------ | --------------------------------------------------------------------- | --------------- | ------------------------ |
| 58–60  | Motor de extracción, propuestas y aplicación por lote con transacción | `API`           | `etl-tres-pestanas.html` |
| 61, 62 | Ver «Documentos»                                                      | `Dato`/`API`    | `etl-tres-pestanas.html` |
| 86     | Generación documental por lote con run log y conciliación             | `API`           | `etl-tres-pestanas.html` |

---

## Autoridades y agentes · `/directorio/autoridades`

Ruta real (item 114, parcial): listado paginado con facetas por tipo, institución y región;
criterio autoridad vs. agente; panel con casos vinculados y PII bajo demanda con motivo
auditado (`GET /v1/autoridades[/{id}[/pii]]`).

| Item | Qué falta                                                                                                      | Por qué no está | Mockup          |
| ---- | -------------------------------------------------------------------------------------------------------------- | --------------- | --------------- |
| 114  | Prefectos, subprefectos, sectoristas PCM, alcaldes y direpros —fuera de PRODUCE— y la agenda de cada autoridad | `Dato`          | — (por dibujar) |

**Nota de dato.** El padrón de extensionistas ya está cargado
(`migration/63_autoridades_extensionistas_2026_11_25.sql`): **21 personas** —20 por
jurisdicción y la Coordinación Nacional— con `region_id` derivado de la jurisdicción,
`nivel_gobierno = 'Nacional'`, el detalle de provincias en `perfil_descripcion` y el
teléfono cifrado en `core.actor_datos_personales` (se lee con motivo auditado desde la
ficha). El universo «Actor público»/persona pasa de **108 a 129** filas: 102 autoridades y
27 agentes. Las 20 filas de jurisdicción llevan cargo «Extensionista» y aparecen como
agente; la Coordinación Nacional lleva «Coordinador Nacional» y aparece como autoridad.

---

## Inicio de sesión · `/acceso`

| Item | Qué falta                                                     | Por qué no está | Mockup |
| ---- | ------------------------------------------------------------- | --------------- | ------ |
| 48   | Sólo el segundo factor; la expiración por inactividad ya está | `Bloqueado`     | —      |

La sesión ya caduca a las 8 h, el login va contra la base y el cierre de sesión existe.
La **inactividad** ya expira a los 30 minutos, avisa en el último minuto con «Seguir en
sesión» y se coordina entre pestañas (`BroadcastChannel`); al expirar lleva a
`/acceso?motivo=inactividad`. El **segundo factor** sigue bloqueado hasta definir proveedor
y flujo institucional.

---

## Búsqueda global · `/busqueda`

**Sin pendientes.** El ítem 30 quedó cerrado el 2026-11-28: alertas, compromisos,
documentos y actores abren su **ficha propia** con `?abrir=` (código, id o
`actor_uid` según la entidad) y la insignia «Abre ficha propia» lo anuncia
(`features/busqueda/busqueda.mapeo.ts`, `busqueda-ficha.component.ts`). Ver la
segunda ronda del cierre, más arriba.

La búsqueda cubre las seis entidades, agrupa los resultados y muestra el territorio.

---

## Centro de notificaciones · `/notificaciones`

Sin pendientes. La pantalla muestra categoría, estado y fecha, marca lectura (`POST /api/v1/notifications/{id}/leer`), desmarca (`PATCH /api/v1/notifications/{id}` con `estado=pendiente`) y «marcar todas» (`POST /api/v1/notifications/leer-todas`); resalta «Sin leer», lleva el contador «N sin leer» y filtra por estado en la URL. El **punto con contador de la campana ya está en el shell** (`layouts/shell/shell.component.html` + `core/http/notificaciones.service.ts`), alimentado por `noLeidas` del `GET`.

---

## Ayuda y criterios · `/ayuda`

Sin pendientes. La ayuda navegable, el glosario y la hoja de atajos ya están.

---

## Preferencias · `/preferencias`

| Item   | Qué falta                                                            | Por qué no está | Mockup |
| ------ | -------------------------------------------------------------------- | --------------- | ------ |
| 28, 47 | Tamaño de página efectivo y ámbito/avisos persistidos en el servidor | `Dato`          | —      |

Tema y densidad se guardan y **se persisten en la cuenta** (`PATCH /v1/preferences`, `core.usuario_preferencia`, migración 62). El tamaño de página aparece deshabilitado con nota: la API valida `tamanoPagina`, pero ningún listado lo consume todavía. El ámbito y los avisos siguen en `localStorage`.

---

## Shell · cabecera y menú

**Mockup:** `registrar-menu.html`.
Ya están hechos el nombre institucional, la navegación por grupos, los atajos `Ctrl/⌘+K` y
`/`, la marca que enlaza al panorama territorial (`/mapa`), el chip de ámbito con «Sesión» y
los cinco alcances (que actualiza la preferencia y el parámetro `alcance` en `/mapa` y
`/casos`), la navegación por teclado del menú y el contador de notificaciones.

| Item | Qué falta                                               | Por qué no está | Mockup                |
| ---- | ------------------------------------------------------- | --------------- | --------------------- |
| 65   | Abrir el formulario de registro sin cambiar de pantalla | `Implementar`   | `registrar-menu.html` |

Hoy «Registrar ▾» navega a la página de destino y abre el panel allí. «Reunión» sigue
visible y deshabilitada hasta que exista la capa de reuniones.

---

## Transversal a todas las pantallas

Pendientes que no pertenecen a una vista concreta.

| Item     | Qué falta                                                                                                                                                                                              | Por qué no está | Estado            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ----------------- |
| 29       | Rango de fechas compartido: `shared/ui/rango-fechas.component.ts` existe (7 d, 30 d, mes, año y fechas libres) y no lo consume ninguna vista                                                           | `Implementar`   | Parcial           |
| 32       | Pruebas de formularios (19 `*.spec.ts`) y verificar contrastes AA del tema oscuro                                                                                                                      | `Implementar`   | Parcial           |
| 35       | Recorte territorial por región: el sectorista ve por defecto sus regiones en `/casos` y en la exportación. **Falta** la política RLS de región y el recorte de `/mapa`, que sigue filtrando en cliente | `Bloqueado`     | Parcial           |
| 36       | Usar el ubigeo como clave donde todavía se casa por nombre de región: hecho en `region`/`sinregion` (1, 2 o 6 dígitos), **falta** en el resto de cruces por nombre                                     | `Implementar`   | Parcial           |
| 42, 43   | Registrar en auditoría cada descarga: `audit.descargas` y su cableado están escritos (migración `88`) y falta **aplicar la migración**                                                                 | `API`           | Hecho sin aplicar |
| 57       | Aging / antigüedad para dashboards y bandeja (series y zona horaria ya están)                                                                                                                          | `Dato`          | Parcial           |
| 66       | Un descriptor por entidad que genere los formularios y lea los catálogos de la API                                                                                                                     | `Implementar`   | Pendiente         |
| 69       | Un solo componente de tabla: `shared/ui/tabla.component.ts` ya sirve alertas, compromisos, notificaciones y reportes; casos, documentos, actores y demandas mantienen la suya                          | `Implementar`   | Parcial           |
| 113 · X6 | Ámbito de subsector por rol: Dirección y Secretaría General ven ambos; cada Vice-ministerio el suyo                                                                                                    | `Bloqueado`     | Pendiente         |

**Sobre el 113.** No es una pantalla: es una regla de sesión. Hoy no existe rol de
viceministerio ni ámbito de subsector, así que primero hay que tocarlo en el modelo de
permisos y en la seguridad por fila.

---

## Pantallas sin ruta o sin cerrar

Piezas acordadas que todavía no son pantalla. Las demás se construyeron: Dashboard
(`/dashboard`), RED-RADAR (`/red-radar`), Matriz de conflictividad
(`/matriz-conflictividad`), Archivo de sugerencias (`/gobierno-sugerencias`), Exportaciones
(`/exportaciones`), Administración (`/administracion`), Consola ETL (`/administracion/etl`)
y Autoridades (`/directorio/autoridades`).

| Pantalla           | Items   | Qué falta                                                                                                                     | Por qué no está | Mockup                    |
| ------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------- |
| Perfil territorial | 119–124 | Catálogo de artes de pesca, OSPA por caleta, demandas por OSPA y matriz región × recurso; sin el catálogo de artes no hay eje | `Dato`          | `perfil-territorial.html` |
| Envíos y auditoría | 55      | Vistas de envíos con acuse y auditoría consultable                                                                            | `Diseño`        | —                         |

**Nota de dato.** `dim_autoridades` tiene 2 filas, clima social 7 y 6, y el puente
caso–recurso 0. El catálogo de artes de pesca no existe como tabla. El puente 119–124 está
dibujado en `mockups/perfil-territorial.html`; no se construye hasta tener el dato.

La **matriz del equipo** no es una pantalla pendiente: ya está montada en `/compromisos`.
Lo que falta son el XLSX y la aplicación del import (ver «Casos»).

---

## Lo que no es una pantalla

Productos documentales y capacidad de análisis. No se dibujan como vista porque su salida es
un documento, un trabajo en lote o un método.

| Pieza                                 | Items    | Qué es                                                                                                                                |
| ------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Anexo 15 · matriz de conflictividad   | vista 15 | Vista imprimible en `/matriz-conflictividad`; mockup en `anexo-15-matriz-conflictividad.html`.                                        |
| Anexo 14 · seguimiento de compromisos | 25       | **Hecho:** `GET /v1/export/anexo-14` en HTML, PDF, XLSX y JSON, y entrada en la galería de anexos.                                    |
| Generador de anexos                   | 75, 86   | Un endpoint y un run log por anexo, con plantilla y revisión humana (14 y 15 ya salen).                                               |
| Clima social para mensajería          | 78       | **Endpoint hecho** (`GET /v1/export/clima-social/mensajeria`); falta la aplicación que lo consume.                                    |
| Análisis del caso                     | 79–84    | Triangulación, recurrencia, análogos y lecciones. `GET /v1/export/caso/{codigo}/analisis` existe; los Anexos 8 y 9 siguen pendientes. |

---

## Aplazado o descartado

| Item | Qué era                                       | Estado                                                               |
| ---- | --------------------------------------------- | -------------------------------------------------------------------- |
| 90   | Retirar el mapa del panorama                  | **Descartado.** El mapa se conserva: es la entrada del sistema.      |
| 33   | Modos M_ACERVO, M_ZONA y M_MAPA               | **Aplazado.** Hay una sola vista territorial por decisión de diseño. |
| 54   | Módulos M_RED y M_SIM                         | **Aplazado a 2027.** Antes hay que definir qué datos consumen.       |
| 8    | Ruta de atención con el vocabulario del ciclo | **Retirado de la ficha.** El vocabulario vive en `/ayuda`.           |
| 19   | «Próximo paso» en la ficha                    | **Retirado** junto con la ruta de atención.                          |
| 17   | Documentación normativa en la ficha           | **Absorbido** por «Documentos del caso» (item 103).                  |

---

## Reglas ya decididas (no reabrir)

| Regla | Qué quedó decidido                                                                                                                                                |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1    | La Ruta de atención sale de la ficha. Los cinco componentes del ciclo se explican en `/ayuda`.                                                                    |
| X2    | El mapa se conserva y es la pantalla de entrada. Sólo se sustituye por una capa con geometría real.                                                               |
| X3    | **Latente** = Diferencia + Controversia. **Manifiesto** = Conflicto social + Crisis social. Se aplica agrupando el nivel de conflictividad; no crea estado nuevo. |
| X4    | La completitud sale del expediente y se muestra en bandeja y dirección.                                                                                           |
| X5    | «Demandas sin caso» sale de la barra de Casos y vive en su ruta propia.                                                                                           |
| X6    | Dirección y Secretaría General ven ambos subsectores; cada Vice-ministerio, sólo el suyo. Es ámbito de sesión.                                                    |
| X7    | La temática no se muestra en la interfaz (2026-11-24). Se conserva en la base porque el segmento temático está impreso en `codigo_caso`.                          |

**X7 aplicado (2026-11-24).** La matriz demandas–intervenciones de la ficha del caso ya no
pinta la temática bajo la demanda (`caso-detalle.page.html`); el modelo y el selector de
alta se conservan, porque el segmento temático compone `codigo_caso`.

---

## Cierre del 2026-11-28

Lo que se construyó y verificó en esta ronda. No es una lista de pendientes: es la
evidencia de que los ítems correspondientes ya no aparecen arriba.

| Vista               | Qué quedó hecho                                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Alertas**         | Botón **Exportar todo** (CSV y XLSX) que vuelca el listado completo con los filtros vigentes, vía `GET /api/v1/export/alertas`; tope de 5000 filas con aviso legible al superarlo.               |
| **Alertas**         | El panel muestra la **herencia del caso vinculado**: resumen, actores (nombre · cargo/rol) y demandas con su estado, tomados del detalle de la alerta y con `GET /cases/{codigo}` como respaldo. |
| **Alertas**         | Bloque «Pegar reporte completo» en el alta y la edición: copia la plantilla, pega el reporte y lo reparte en los campos con `parsearPlantillaAlerta`.                                            |
| **Alertas**         | Los hechos ya no guardan la fecha dentro del texto: `85` y `86` la movieron a `alerta_hechos.fecha` y quitaron la viñeta `*`; `hechos_recientes` se recompone como texto derivado.               |
| **Compromisos**     | Listado con las seis columnas pedidas: Redacción · Fuente · Fecha · Plazo · Oficina responsable · Estado de cumplimiento. El panel muestra la **institución** cuando la API la trae.             |
| **Directorio**      | Importación de actores desde **`.xlsx`/`.xlsm`** (además del CSV), con columna opcional **Foto** que sube el medio y deja `tieneContenido=false` si no hay bytes.                                |
| **Directorio**      | `Foto.tieneContenido` en el dominio y helper `urlFoto()`, que prefiere `/api/v1/media/<id>/contenido` y respeta las URL externas.                                                                |
| **Directorio**      | La ficha de contacto retira «Clasificación de la información» y «Descripción del perfil» pasa a **«Ámbito de acción»**, justificado.                                                             |
| **Locales**         | Mapa por local con la dirección explícita cuando falta y sección «Otros riesgos» leída de la descripción en markdown.                                                                            |
| **Casos**           | Cronología y WhatsApp en fecha compacta `02NOV2025`; el formato es único en toda la SPA (`shared/formato-fecha.ts`).                                                                             |
| **Carga histórica** | `87` amplía a `text` `core.actores.cargo_actual` y `core.reuniones_dialogo.titulo`, para no truncar el libro del sectorista.                                                                     |

**Migraciones aplicadas en la ronda:** `85`, `86`, `87`. Sigue pendiente `82`
(porteo de mesas). El estado completo está en
[`../06_operacion/migraciones-neon-estado.md`](../06_operacion/migraciones-neon-estado.md).

### Segunda ronda del 2026-11-28 · backend aditivo, territorio y búsqueda

Capa de servidor y de datos, más el remate de las vistas que dependían de ella.

| Vista / pieza   | Qué quedó hecho                                                                                                                                                                                                                                                             |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Compromisos** | `3.1` · El listado y el detalle **unen `core.entidades`** por la unidad responsable y exponen `institucionSiglas` / `institucionNombre`; la columna y el panel muestran la institución cuando existe.                                                                       |
| **Compromisos** | Franja de **estadísticas** sobre `GET /v1/commitments/estadisticas`: total · cumplidos · en proceso · vencidos y ranking de oficinas con su % de cumplimiento.                                                                                                              |
| **Compromisos** | La sección del expediente **cambió de lugar**: ahora va justo después de _Demandas_ (antes quedaba tras _Alertas vinculadas_).                                                                                                                                              |
| **Casos**       | `3.7` · **Ámbito por defecto** del sectorista: `resolveDataScope` inyecta sus regiones de `core.usuario_territorio` en `GET /v1/cases` salvo que pida otro recorte. La vista preselecciona la región cuando hay una y, con varias, avisa «Tu ámbito: N regiones asignadas». |
| **Casos**       | La **exportación** aplica el mismo recorte (`entidad=casos`): antes un sectorista podía bajar casos de otras regiones.                                                                                                                                                      |
| **Casos**       | `3.6` · El **ubigeo** sirve como clave donde antes se casaba por nombre: `region`/`sinregion` aceptan 1, 2 o 6 dígitos (región o distrito) y el nombre normalizado queda como respaldo.                                                                                     |
| **Alertas**     | **Búsqueda por sectorista** con el mismo `q` del listado (sin input nuevo): `core.nombres_sectoristas()` resuelve el nombre para todos los roles; el placeholder lo declara.                                                                                                |
| **Alertas**     | **Motivo de descarte** visible: `triajeEstado`, `motivoDescarte` y `duplicadaDeCodigo` viajan en la lista y en la ficha, con sección «Triaje» cuando la alerta está descartada o duplicada.                                                                                 |
| **Alertas**     | **Búsqueda de duplicados** (`GET /v1/alerts/duplicados` + `alerta-triaje.component`) antes de registrar o como acción de fila; motivos con código de alerta duplicada.                                                                                                      |
| **Locales**     | Sin coordenadas: **mapa embebido** a nivel de calle por dirección (`maps.google.com/maps?q=…&z=17&output=embed`), nota de vista aproximada y enlace a Google Maps.                                                                                                          |
| **Búsqueda**    | `3.5` · Las fichas propias abren por `?abrir=`: alertas por código, compromisos y documentos por id, actores por `actor_uid`. La insignia «Abre ficha propia» lo indica.                                                                                                    |
| **Transversal** | **Auditoría de descargas** (`audit.descargas`, migración `88`): cada exportación registra usuario, rol, entidad, formato, filtros, filas, IP y `user_agent`. Sin la migración, la descarga sigue y sólo queda un aviso.                                                     |

**Migración de esta ronda:** `88` (auditoría de descargas) **aplicada** el
28/11/2026. No se necesitó DDL para la búsqueda por sectorista: se resolvió con
`core.nombres_sectoristas()` de la `74`, ya aplicada.

### Tercera ronda del 2026-11-29 · mesas de alcance nacional

Regla de negocio: una mesa de diálogo cuyo ámbito abarque **más de tres
regiones** se considera de alcance **Nacional**. Lo resuelve la migración `89`,
ya aplicada:

| Pieza          | Qué quedó hecho                                                                                                                                                                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Base**       | `core.mesas_dialogo.es_nacional` (DEFAULT `false`) y `core.casos.alcance_override` (nullable, FK a `core.cat_alcances_geograficos`).                                                                                                                                        |
| **Derivación** | `core.alcance_caso(uuid)` devuelve `coalesce(alcance_override, <cálculo previo>)`: la semántica anterior (macroregión única, o 5 si abarca varias, o NULL sin regiones) queda intacta y el override sólo actúa cuando está definido.                                        |
| **Datos**      | Se marcan `OAIPCS-001/002/003` (25 regiones), `OAIPCS-013` (5), `OAIPCS-015` y `OAIPCS-034` (texto «Nacional»). Con la `91` se suman `OAIPCS-004` y `OAIPCS-005` (ámbito `Nacional`) y `OAIPCS-012` (los cinco departamentos del VRAEM). Total: **nueve** mesas nacionales. |
| **API mesas**  | `GET /v1/mesas` y `/v1/mesas/{codigo}` envían `esNacional` y `ambitoDetalle`; `ambito` pasa a `«Nacional»` en esas filas conservando el texto crudo en `ambitoDetalle`. Contra una base sin la 89, `esNacional` degrada a `false`.                                          |
| **Vista**      | El panel de la mesa muestra el chip **Nacional** y, debajo, la cobertura detallada («Cobertura: …»). El listado muestra «Nacional» en la columna Ámbito.                                                                                                                    |

**Migraciones de esta ronda:** `89` (columnas y override), `90` (trigger que
deriva `es_nacional` y propaga el alcance al caso espejo) y `91` (ámbito de las
mesas 004/005/012), aplicadas y verificadas. La regla «más de tres regiones ⇒
Nacional» ya no se recalcula a mano: es un trigger `SECURITY DEFINER` que
deriva la marca en cada escritura y mantiene el `alcance_override` del caso.

---

## Ronda 2026-11-28 · ajustes de interfaz

| Área                    | Qué cambió                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shell**               | Se eliminó el borde de 1 px entre secciones del menú colapsado: el estado replegado y el instante cero del hover son ya idénticos. El «+ Nuevo» suma **Actor** (persona) junto a Organización e Institución.                                                                                                                                                        |
| **Casos**               | Fuera el conmutador Abiertos/Archivados y el desplegable Región; los filtros restantes tienen tope de ancho en % (la búsqueda no). Se retiró el botón «Nuevo caso»: el alta vive sólo en el encabezado. En el alta desaparecen Alcance derivado, Naturaleza y Temática, y el check **Nacional** sustituye a la derivación manual.                                   |
| **Alertas**             | Estado binario en el filtro: **Atendidas / Pendientes** (`Pendiente` se traduce a `coalesce(paso_actual,0) < 5`; los cinco valores del flujo siguen vigentes para las etiquetas). La celda del revisor deja de pintar la fecha.                                                                                                                                     |
| **Actores**             | Sin menú «Nuevo» propio. El campo Organización es un buscador con despliegue de alto fijo y «＋ Añadir nueva organización» al pie. La ficha muestra **casos en los que participa** (`GET /v1/actors/{uid}/casos`, aditivo) y la **región derivada** de esos casos cuando el actor no la declara.                                                                    |
| **Lista de asistencia** | Deja de ser estado de la página y pasa a `ListaAsistenciaService` (`providedIn: 'root'`) con componente propio montado en actores y organizaciones. El diálogo del padrón se fusionó en el cajón «Generar lista de asistencia»; las organizaciones entran como grupo y aportan sus integrantes al Excel; el PII del lote es resiliente por actor (`noDescifrados`). |
| **Organizaciones**      | El detalle muestra región (declarada o derivada de sus integrantes), integrantes con nombre y los botones Editar/Eliminar en la cabecera. La ruta acepta `?alta=organizacion` / `?alta=institucion`.                                                                                                                                                                |
| **Autoridades**         | Se retiró la nota de «Criterio»; el conmutador Todos/Autoridad/Agente es un `select` en la barra de búsqueda; la ficha inline ya abre el panel de edición.                                                                                                                                                                                                          |
| **Modales**             | Editar (lápiz) y Eliminar/Baja (papelera) viven en la cabecera, junto a la X, en actor, organización, compromiso, documento, archivo, alerta y sugerencias.                                                                                                                                                                                                         |

**Operación de datos:** `scripts/_marcar_alertas_atendidas_2026-11-28.mjs` llevó a
`paso_actual = 5` las 53 alertas con `fecha_reporte < 2026-11-01` (respaldo en
`backups/alertas_paso_actual_2026-11-28.json`, revertible con `--rollback`).

---

## Cuarta ronda del 2026-11-28 · datos, territorio derivado y mensajería

Ronda de backend/datos, directorio, reuniones y remate de bugs del expediente.

| Área                  | Qué quedó hecho                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Organizaciones**    | `GET /v1/organizaciones` proyecta `region` (`r.nombre`) por `left join core.regiones` sobre el actor de la organización: **119 de 224** con región. El detalle ya la mostraba; ahora la API la sirve en el listado.                                                                                                                                                                      |
| **Región de actores** | `scripts/_derivar_region_actores_2026-11-28.mjs`: **+63 actores** con región, sólo donde `region_id is null`. Hoy **619 de 1594 (38,8 %)**. Cuatro pasos: legado (`c13`), membresía, caso ancla y matriz. Nunca sobrescribe; pasos de caso/matriz sólo para `tipo_actor_id = 2` (Actor social). Idempotente, con `--rollback`.                                                           |
| **Directorio DVPA**   | Carga de **186 actores** desde el XLSX, con 2 membresías y 186 nodos KAG. Sin PII en claro. Idempotente, `--rollback` probado.                                                                                                                                                                                                                                                           |
| **Membresías**        | `organizacion_ancla_uid` en **292** personas, `caso_ancla_id` en **45**, `cargo` en **249** membresías (de `core.actores.cargo_actual`, respaldo `legacy.dim_actores.c06`). `valid_to` queda NULL: no hay fuente de cese.                                                                                                                                                                |
| **Expediente**        | `hechosVisibles` deja de aplicar la ventana de 6 meses: la cronología muestra **todos** los eventos con fecha (recientes → antiguos). La ventana sobrevive sólo en la exportación. `filasDemandas` muestra **todas** las demandas de la ficha.                                                                                                                                           |
| **Mapa**              | Los flotantes y el panel de capas bajan a `96px`; `isolation: isolate` en `.panel-mapa` deja el shell por encima sin tocar el `z-index` de Leaflet. Se elimina la capa de burbujas (y `centroides.regiones.ts`); la selección de región pasa al clic del polígono con borde resaltado.                                                                                                   |
| **Shell**             | `DIRECTORIOS` desaparece: sus cuatro enlaces viven bajo **INTERVENCIÓN** (Reuniones · Productos del diálogo · Reporte de actividad · Actores · Organizaciones · Autoridades y agentes · Auditorios).                                                                                                                                                                                     |
| **Mensajería**        | `shared/ui/mensaje-panel.component.ts` (compositor por destinatarios con PII por lote y motivo «Enviar mensaje»), FAB `Enviar mensaje` en actores, organizaciones y autoridades. En auditorios no hay FAB: la acción vive en la ficha y en la barra de selección, con el panel montado como overlay hermano.                                                                             |
| **Reuniones**         | La vista deja de tener formularios y pasa a **listado CRM**: aviso a participantes, «iniciar ahora» (`PATCH /v1/reuniones/{id}` con `fecha = now()`, `programada = false`) y alta de participantes con búsqueda en actores e instituciones (`GET /v1/reuniones/{id}/participantes` + `POST /v1/resultados/asistentes`). Sembradas 2 reuniones futuras y 15 participantes en 5 reuniones. |
| **Alertas**           | Sin botón «Registrar alerta» (el alta sigue en el menú «Nuevo» del shell vía `?registrar=alerta`). `app-exportar-alertas-menu` deja de usarse. La barra de selección unifica `N seleccionados · Eliminar · Exportar (N)`.                                                                                                                                                                |
| **PII**               | «N actores sin DNI/celular» y «M con datos ilegibles» se separan (`PiiLote.noDescifrados` + `desglosarSinPii`), sin doble conteo.                                                                                                                                                                                                                                                        |
| **Alertas · caso**    | `AlertDetail.alert.casoActualizadoEn` usa `greatest(updated_at)` de casos, demandas, compromisos, cronología y alertas del caso; la UI enlaza el código a `/casos/:codigo` y rotula «Actualizado: …». Mientras carga no se anuncia una ausencia falsa.                                                                                                                                   |

**Diagnósticos sin escritura:** `casos_actores` está casi vacío porque
`cargar_matriz.py` nunca insertó los vínculos (sólo hay 63, del puente legacy y
alta manual); del Excel son derivables **176 pares** en **30 casos**
(`scripts/b2_proponer_casos_actores.py`, dry-run listo, sin ejecutar). El RUC del
legado son **5** filas ya completas (`c14`): las 22 de `c07` son inscripciones
SUNARP y cargarlas como RUC habría corrompido el dato. OSPA no tiene fuente en
ninguna tabla ni documento: ver
[`../06_operacion/OSPA-sin-fuente-2026-11-28.md`](../06_operacion/OSPA-sin-fuente-2026-11-28.md).

---

## Quinta ronda del 2026-11-28 · exportación limpia y vínculos de datos

Ronda centrada en que **el PDF descargable sea la versión limpia** del documento,
más las operaciones de datos que aprueban los vínculos caso↔actor y la recarga del
directorio DVPA.

### Generador de PDF · `lib/export/pdf.ts`

Se reescribió el generador (autocontenido, sin dependencias) y ahora soporta:

| Capacidad               | Detalle                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Orientación**         | `portrait` / `landscape` con `MediaBox` por página.                                                                                                   |
| **Membrete y pie**      | `membrete` (sólo primera página) y `pie` (todas, con «Página X de Y»). `autor` va a `/Info`.                                                          |
| **Prosa**               | `TablaPdf.prosa`: párrafos con viñeta y sangría francesa, sin tabla de una columna.                                                                   |
| **Columnas opcionales** | Si no se declaran, se infiere una por celda; si ninguna tiene título, no se pinta cabecera.                                                           |
| **Tablas largas**       | Se reparten por página repitiendo cabecera y añadiendo ` (cont.)` al título.                                                                          |
| **WinAnsi seguro**      | Normaliza por code points: `→` → `->`, emoji descartado y **un** `?` por code point sin equivalente, con nota al pie «N caracteres no representados». |
| **Fechas**              | `America/Lima`, título en mayúsculas, numeración y `/Info` (`Title`/`Author`/`Producer`/`CreationDate`).                                              |

`lib/export/pdf.spec.ts` cubre 11 casos (orientación, membrete, emoji, flecha,
multipágina, columnas inferidas, celda de 6000 caracteres, prosa, 14 columnas,
alineación) con el runner nativo: `npm run test:lib`.

### Consumidores del PDF

- `export/lib/documento.ts`: `documentoPdf` transporta **`orientacion`** (los anexos de 14
  y 16 columnas ya salen horizontales), añade **membrete institucional**, **pie**
  («DOCUMENTO OFICIAL OAIPCS — SISTEMA AVISA PRODUCE» + fecha/hora Lima + usuario) y
  `autor`. Los bloques de párrafos y la lista de campos sin fuente pasan a **`prosa`**
  en vez de una tabla de una columna «Detalle». Una tabla sin filas imprime su
  `vacia` como prosa. Se propaga la `alineacion` (y `tipo: 'numero'` ⇒ derecha).
- `export/route.ts`: el PDF de una entidad deja de imprimir **claves crudas** recortadas
  a 7 columnas. Ahora usa un **orden de columnas por entidad** (`ORDEN_PREFERIDO`),
  **títulos legibles** (diccionario + troceado de camelCase con acentos), oculta
  identificadores internos, URLs y textos largos (`CAMPOS_OCULTOS_PDF`), formatea
  **fechas `dd/mm/aaaa`** (con hora si la trae), **booleanos Sí/No**, números `es-PE`,
  **aplana objetos** (`geografia` → valores con `·`) y recorta celdas de más de 240
  caracteres. Sube el tope a **9 columnas** y pide **horizontal** cuando hay más de 5.
- `sugerencias/export/route.ts`: la tabla pasa a **11 columnas** (recupera Código,
  Decisión de y Fecha de decisión) en horizontal; el **Sustento** y el **Motivo del
  rechazo** se mueven a un bloque propio «Sustento y decisión», sólo con las filas que
  los tienen.

### Botones de exportación unificados

`casos.page.html` y `demandas-sin-caso.page.html` dejan el `app-exportar-menu` de la
cabecera y conservan **sólo** `app-barra-seleccion`, que ya implementa
`N seleccionados · Eliminar (N) · Exportar (N)`. En casos la barra se pinta siempre que
no estemos en la papelera (antes sólo con selección, así que sin marcar nada no había
exportación).

### Operaciones de datos aplicadas (autorizadas)

| Operación                                                     | Orden | Resultado                                                                                                     |
| ------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------- |
| `scripts/b3_cargar_dvpa.py --rollback --apply`                | 1.º   | Borra los 186 actores del DVPA + 2 membresías + 186 nodos KAG (COMMIT).                                       |
| `scripts/b3_cargar_dvpa.py --apply --excluir-casi-duplicados` | 2.º   | Recarga **164 actores** (excluye 22 casi-duplicados) + 1 membresía + 164 nodos.                               |
| `scripts/b2_proponer_casos_actores.py --apply`                | 3.º   | **175 vínculos** `casos_actores` (176 propuestos, 1 ya existía), `posicion='Neutral'`, `nivel_influencia=50`. |

Se ejecutó B3 **antes** de B2 para que los vínculos apunten a los actores que
sobreviven. Estado final verificado: **1572 actores**, **597 con región**, **238
vínculos**, **31 casos**, **150 actores** vinculados. Respaldos en
`backups/b2_casos_actores_2026-11-28.json` y `backups/dvpa_2026-11-28.json` (este
último quedó sobrescrito con el set de 164).

### Mapa · selección desde los chips

`panorama-distribucion.component.ts`: los chips con región son botones que emiten
`regionSeleccionada`; `mapa.page.ts` lo enlaza con `alSeleccionarRegionChip()`, que
reutiliza `seleccionarRegion()` e ignora clics mientras carga. Nuevo spec
`panorama-distribucion.component.spec.ts`.

### Corrección del 2026-11-30 · mapeo de columnas del PDF

`ORDEN_PREFERIDO`, `ETIQUETAS` y `PALABRAS` referenciaban claves que **no existen**
en los mapeos de `lib/db/repos/*` (por ejemplo `titulo`, `riesgo`, `distrito`,
`inicio`), porque los repos ya entregan un contrato camelCase en inglés
(`title`, `risk`, `region`, `fechaInicio`). Como el PDF no reetiqueta los datos, el
de casos imprimía en este orden `estado, prioridad, nivelConflicto, region,
demandas, code, title, summary, descripcionRiesgo` y con cabeceras **«Code»** y
**«Title»**.

Las tablas se extrajeron a
`app/api/v1/export/lib/columnas-documento.ts` (`ORDEN_PREFERIDO`,
`ETIQUETAS`, `PALABRAS`, `CAMPOS_OCULTOS_PDF`, `etiquetaDeCampo`,
`anchoDeColumna`, `ordenarColumnas`) con las claves reales de cada entidad, y
`route.ts` sólo orquesta. `app/api/v1/export/lib/columnas-documento.spec.ts` fija
el orden y las cabeceras de `casos` y `alertas` contra las claves reales, y se
ejecuta en `npm run test:lib`.

Además, `geografia` (objeto `distrito` + ubigeo) pasó a `CAMPOS_OCULTOS_PDF` para
no imprimir el ubigeo crudo, y el ancho reducido de las columnas de código ahora
cubre `code`, `codigoCaso`, `casoCode` y `codigoReporte`.

También se corrigió la **orientación de los anexos**: `documentoPdf` y
`documentoHtml` tienen `landscape` por defecto y el flag `vertical` del catálogo
no se usaba, así que las actas (10), ayudas memorias (12) y relatorías (13)
salían apaisadas. `export/anexos/[numero]/route.ts` aplica ahora
`portrait` cuando `definicion.vertical` y el constructor no fijó orientación.

---

## Dónde está el detalle

- [`frontend_detalle.md`](frontend_detalle.md) — catálogo de los 131 items, hallazgos de
  base y carga, capa GIS, contratos de API, duplicidades y prioridad de mockups, más la
  **verificación del 2026-11-24** con evidencia de archivo y línea.
- [`flujos-import-export.md`](flujos-import-export.md) — qué archivo, formato y campos
  espera cada flujo de importación, y qué exporta cada endpoint con qué columnas y
  formatos.
- `mockups/index.html` — índice de los 18 artboards canónicos y 17 variantes.
- [`mapa-sitio.md`](mapa-sitio.md) — barra lateral, rutas y criterio de agrupación.
- [`angular/CONTRATO_API_SPA.md`](angular/CONTRATO_API_SPA.md) — qué endpoint y qué campo
  necesita cada celda.
- [`angular/ESTADO_MIGRACION_ANGULAR.md`](angular/ESTADO_MIGRACION_ANGULAR.md) — estado
  técnico de la migración.
