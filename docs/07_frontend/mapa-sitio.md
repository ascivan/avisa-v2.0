# Mapa de sitio y barra lateral

Corte: **2026-12-28**. Este documento describe la organización vigente de la
consola Angular: los grupos de la barra lateral, las rutas que cada enlace abre
y las pantallas que existen pero no aparecen en el menú. La fuente de verdad del
menú es `angular/src/app/layouts/shell/shell.component.ts` (`ENLACES_NAV`): el
orden del arreglo es el orden de la barra y los grupos se forman por contigüidad.
Las rutas y sus componentes están en `angular/src/app/app.routes.ts` (todo
`loadComponent` perezoso).

Cuando este documento y el código discrepen, manda el código. El estado
pantalla por pantalla, con lo que falta, está en
`docs/07_frontend/frontend.md`.

## Barra lateral

Siete grupos y 29 entradas en `ENLACES_NAV` (28 visibles; «Reporte de
actividad» lleva `oculto: true`), en el orden del arreglo:

| Grupo                | Etiqueta                   | Ruta                          | Condición             |
| -------------------- | -------------------------- | ----------------------------- | --------------------- |
| PANORAMA TERRITORIAL | Panorama territorial       | `/mapa`                       | —                     |
| PANORAMA TERRITORIAL | Dashboard analítico        | `/dashboard`                  | —                     |
| PREVENCIÓN           | Casos                      | `/casos`                      | —                     |
| PREVENCIÓN           | Alertas tempranas          | `/alertas`                    | —                     |
| PREVENCIÓN           | Bandeja RED-RADAR          | `/red-radar`                  | —                     |
| PREVENCIÓN           | Matriz de conflictividad   | `/matriz-conflictividad`      | —                     |
| PREVENCIÓN           | Clima social               | `/clima-social`               | —                     |
| INTERVENCIÓN         | Reporte de actividad       | `/reportes`                   | `oculto: true`        |
| INTERVENCIÓN         | Actores                    | `/directorio/personas`        | —                     |
| INTERVENCIÓN         | Organizaciones             | `/directorio/organizaciones`  | —                     |
| INTERVENCIÓN         | Instituciones              | `/directorio/instituciones`   | —                     |
| INTERVENCIÓN         | Autoridades y agentes      | `/directorio/autoridades`     | —                     |
| INTERVENCIÓN         | Locales                    | `/directorio/locales`         | —                     |
| INTERVENCIÓN         | Reuniones                  | `/reuniones`                  | —                     |
| INTERVENCIÓN         | Productos del diálogo      | `/resultados`                 | —                     |
| SEGUIMIENTO          | Compromisos                | `/compromisos`                | —                     |
| SEGUIMIENTO          | Acciones sensibles         | `/acciones-sensibles`         | —                     |
| SEGUIMIENTO          | Compromisos multisectoriales | `/compromisos-multisectoriales` | —                  |
| SEGUIMIENTO          | Validación de compromisos  | `/compromisos/validacion`     | —                     |
| GESTIÓN DE IYC       | Documentos                 | `/documentos`                 | —                     |
| GESTIÓN DE IYC       | Extracción de mensajes     | `/extraccion`                 | `soloSiPuedeEditar`   |
| GESTIÓN DE IYC       | Archivo de sugerencias     | `/gobierno-sugerencias`       | —                     |
| GESTIÓN DE IYC       | Plantillas                 | `/exportaciones`              | —                     |
| GESTIÓN DE IYC       | Anexos                     | `/anexos`                     | —                     |
| MI ESPACIO           | Resumen operativo          | `/resumen`                    | —                     |
| MI ESPACIO           | Bandeja de trabajo         | `/bandeja`                    | —                     |
| MI ESPACIO           | Archivo                    | `/archivo`                    | `soloSiPuedeEliminar` |
| ADMINISTRACIÓN       | Administración             | `/administracion`             | `soloSiEsAdmin`       |
| ADMINISTRACIÓN       | Consola ETL                | `/administracion/etl`         | `soloSiEsAdmin`       |

**Retirada del menú.** Sólo **Reporte de actividad** (`/reportes`) sigue en
`ENLACES_NAV` marcada `oculto: true`; su ruta sigue viva por URL. No se borró el
componente ni la ruta: sólo dejó de dibujarse en la barra.

- **Archivo** sólo se muestra a los roles con capacidad de eliminar. Reúne en
  una sola vista los registros anulados de casos, alertas, demandas, documentos
  y compromisos. `/papelera` sigue existiendo como redirección a `/archivo`.
- **Extracción de mensajes** sólo se muestra a los roles con capacidad de
  escritura (`soloSiPuedeEditar`). Importa mensajes de WhatsApp y correos y
  gestiona sus keywords; la configuración de accesos queda reservada al rol
  `administrador`.
- **Administración** y **Consola ETL** sólo se dibujan para el rol
  `administrador`. `Administración` cubre usuarios, catálogos, configuración y
  lista blanca de correo; la consola ETL muestra ejecuciones y resumen de la
  última carga.
- **Actores** abre `/directorio/personas`: la vista de Actores con filtro fijo
  de personas (data `naturalezaFija: 'persona'`, mismo componente que
  `/directorio/actores`, la matriz completa).
- **Instituciones** (`/directorio/instituciones`) ya no es una redirección:
  carga `InstitucionesPage` y convive en la barra con **Organizaciones**.

## Criterio de agrupación

- **Panorama territorial** es la puerta de entrada geográfica. El panorama abre
  el listado de casos ya filtrado por región; no duplica la gestión del caso.
  El **Dashboard analítico** vive en el mismo grupo porque es otra lectura del
  mismo cuerpo de datos (series, distribuciones y comparaciones).
- **Prevención** reúne el trabajo preventivo: el caso y la alerta temprana. El
  triaje de señales de **RED-RADAR** y la **matriz de conflictividad** (Anexo 15)
  están en el grupo; la lectura de clima social también.
- **Intervención** conserva los productos del diálogo (actas, ayudas memoria,
  relatorías), los resultados, las reuniones y las vistas del directorio
  (personas, organizaciones, instituciones, autoridades y agentes, y locales).
  **Reporte de actividad** sigue en el grupo con `oculto: true`.
- **Seguimiento** es el ciclo de los compromisos y sus hitos. Aloja las tres
  clases de la migración 114 —**Compromisos** (`/compromisos`), **Acciones
  sensibles** (`/acciones-sensibles`) y **Compromisos multisectoriales**
  (`/compromisos-multisectoriales`)—, además de **Validación de compromisos**
  (`/compromisos/validacion`), la matriz del equipo
  (demandas–intervenciones) y su importación desde Excel.
- **Gestión de IyC** agrupa la producción documental y los reportes: el árbol de
  documentos es además la vista central del RAG e incluye, junto a los
  documentos del expediente, las ramas **Normativas** (`core.normativas`) y
  **Otros documentos** (`core.otros_documentos`). Aquí viven también
  **Extracción de mensajes** (`/extraccion`), **Gobierno y sugerencias**
  (propuestas y su triaje), **Plantillas** (`/exportaciones`: Anexos 14 y 15,
  informes y mensajería de clima social) y **Anexos** (`/anexos`).
- **Mi espacio** son las vistas de trabajo personal y el archivo.
- **Administración** es la trastienda de sólo-lectura/gestión de parámetros y la
  consola de ejecuciones ETL, fuera del flujo operativo.

## Reportes de monitoreo

Los «reportes de monitoreo» del item 103 de los mockups no son un bloque ni una
ruta propios. Son el seguimiento de los compromisos, que vive en las tres vistas
de SEGUIMIENTO de la migración 114: `/compromisos`, `/acciones-sensibles` y
`/compromisos-multisectoriales` (compromisos, hitos, vencimientos y semáforo).

No se crea una vista aparte ni se duplica el dato. El seguimiento se consulta y
se actualiza en esas tres vistas.

## Rutas fuera del menú

Existen y siguen funcionando, aunque no tengan enlace en la barra. Todas las
listadas aquí tienen componente salvo las que se marcan como redirección.

| Ruta                              | Motivo                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `/`                               | Redirige a `/mapa`.                                                                                                             |
| `/acceso`                         | Inicio de sesión; fuera del shell y protegido por `visitanteGuard`.                                                             |
| `/formulario-compromisos/:token`  | Formulario público de avance; fuera del shell y sin sesión (token).                                                             |
| `/formulario-multisectorial/:token` | Alias del formulario público multisectorial; mismo componente.                                                                |
| `/directorio`                     | Portada visual con los accesos del directorio.                                                                                  |
| `/directorio/actores`             | Matriz histórica que mezcla personas y organizaciones; se conserva para enlaces directos (por ejemplo desde la ficha del caso). |
| `/casos/sin-caso`                 | Demandas registradas que todavía no tienen caso.                                                                                |
| `/casos/:codigo`                  | Detalle del caso.                                                                                                               |
| `/mesas`                          | Mesas de diálogo.                                                                                                               |
| `/direccion`                      | Tablero de dirección con desglose regional.                                                                                     |
| `/busqueda`                       | Búsqueda global.                                                                                                                |
| `/notificaciones`                 | Bandeja de notificaciones.                                                                                                      |
| `/reportes`                       | **Oculta de la barra (`oculto: true`).** Reporte de actividad (Anexo 17).                                                       |
| `/ayuda`                          | Ayuda y criterios.                                                                                                              |
| `/preferencias`                   | Preferencias de la cuenta.                                                                                                      |
| `/papelera`                       | **Redirección** a `/archivo`.                                                                                                   |
| `/**`                             | Comodín que redirige a la raíz (y por tanto a `/mapa`).                                                                         |

## Etiquetas con criterio propio

Las etiquetas de `docs/07_frontend/mockups/` son la referencia, con estas
decisiones explícitas:

- **Locales** en el menú, **Locales** en la página: la navegación dice
  «Locales» (`ENLACES_NAV`) y la ruta sigue siendo `/directorio/locales`;
  el sustantivo interno de la vista es «local». Es una inconsistencia declarada
  y pendiente de unificar.
- **Archivo de sugerencias** es el rótulo literal de `ENLACES_NAV` para
  `/gobierno-sugerencias`; la ruta conserva el prefijo histórico `gobierno-`.
- **Organizaciones** e **Instituciones** conviven en la barra: la primera abre
  `/directorio/organizaciones` y la segunda `/directorio/instituciones`
  (`InstitucionesPage`).
- **Autoridades y agentes** es la cuarta vista del directorio; no existía en el
  mapa anterior y ya está en la barra.
- Las **alertas vinculadas** al caso se mantienen tal como están.

## Nomenclatura

- La conflictividad se describe como **latente** o **manifiesta**; nunca
  «activa».
- Se escribe **GORE** (gobierno regional).
- El dato ausente se declara («sin dato» o «—»); no se estima ni se completa.
