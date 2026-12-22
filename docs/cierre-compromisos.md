# Cierre de modificaciones simples — RF-05 Compromisos (CO-S1 a CO-S12)

Fecha: 2026-12-22

Alcance: ítems simples de la sección 2.4 del documento de modificaciones y de la
clasificación `docs/clasificacion-modificaciones-avisa.md`. No se implementaron
los ítems complejos CO-C1 a CO-C7.

## Resultado

| Código | Descripción | Estado | Archivos tocados |
| --- | --- | --- | --- |
| ~~CO-S1~~ | ~~Listado: columnas Código, Región, Compromiso (redacción), Tipo de compromiso, Estado y Área responsable.~~ | **Ya estaba.** Las columnas están definidas en `columnasListado` y se pintan en la tabla. | — (verificado en `angular/src/app/features/compromisos/compromisos.page.ts` y `.html`) |
| ~~CO-S2~~ | ~~Listado: pestañas Vigentes · Cumplidos · Desestimados · Todos.~~ | **Cerrado.** Se reordenaron las pestañas al orden solicitado. | `angular/src/app/features/compromisos/compromisos.page.ts` |
| ~~CO-S3~~ | ~~Listado: selector de vistas Lista · Indicadores.~~ | **Cerrado.** Se renombraron las vistas «Tabla» → «Lista» y «Estadísticas» → «Indicadores». | `angular/src/app/features/compromisos/compromisos.page.html`, `angular/src/app/features/compromisos/estadisticas-compromisos.component.html` |
| ~~CO-S4~~ | ~~Listado: filtros Región, Área responsable, Tipo de compromiso, Origen y Temática.~~ | **Ya estaba.** Los cinco filtros están presentes, incluido el selector de espacio/mesa dentro de Origen. | — (verificado en `angular/src/app/features/compromisos/compromisos.page.html`) |
| ~~CO-S5~~ | ~~Listado: franja de resumen (Establecidos y desglose de Vigentes) y botón informativo.~~ | **Cerrado.** Se añadió la franja con Establecidos, Vigentes (pendientes/vencidos), barra proporcional y botones informativos con glosario; respeta los filtros activos. | `angular/src/app/features/compromisos/compromisos.page.ts`, `angular/src/app/features/compromisos/compromisos.page.html` |
| ~~CO-S6~~ | ~~Listado: orden por defecto (vencidos primero).~~ | **Ya estaba.** La API ordena primero los vencidos, luego los vigentes pendientes y al final los terminales. | — (verificado en `lib/db/repos/commitments.ts`) |
| ~~CO-S7~~ | ~~Exportar: formato PDF con código legible y ancho ajustado.~~ | **Ya estaba.** El PDF incluye la columna Código y el generador calcula un ancho mínimo por columna para que los códigos no se partan ni desborden. | — (verificado en `lib/export/pdf.ts` y `app/api/v1/export/lib/columnas-documento.ts`) |
| ~~CO-S8~~ | ~~Exportar: Matriz Anexo 14 y Reporte Mensual.~~ | **Cerrado.** Se añadieron ambas descargas Excel dentro del menú Exportar del listado, respetando los filtros activos. | `angular/src/app/core/http/descargas.ts`, `angular/src/app/shared/ui/exportar-menu.component.ts`, `angular/src/app/shared/ui/exportar-menu.component.html`, `angular/src/app/shared/ui/barra-seleccion.component.ts`, `angular/src/app/features/compromisos/compromisos.page.ts`, `angular/src/app/features/compromisos/compromisos.page.html` |
| ~~CO-S9~~ | ~~Control de acceso por roles en Compromisos.~~ | **Cerrado.** Sólo el sectorista OAIPCS escribe el estado de los hitos; el administrador no edita estados de hitos; el área técnica (`consulta_lectura`) puede adjuntar archivos al compromiso sin editar hitos; Alta Dirección queda en consulta. | `angular/src/app/core/permisos/capacidades.service.ts`, `angular/src/app/features/compromisos/compromiso-panel.component.ts`, `angular/src/app/features/compromisos/compromiso-panel.component.html`, `lib/db/repos/commitments.ts`, `lib/db/repos/adjuntos.ts` |
| ~~CO-S10~~ | ~~Catálogos administrables (etiquetas sin alterar códigos).~~ | **Cerrado.** Se añadieron a Administración los catálogos de Temática, Tipo de espacio, Tipo de documento, Prioridad de alerta, Estados del compromiso, Tipologías (perfiles del actor), Tipos de compromiso y Niveles de gobierno; Roles del actor ya existía. Se edita la etiqueta y se conserva el código interno. | `lib/db/repos/admin.ts`, `migration/96_catalogos_compromisos.sql`, `angular/src/app/features/administracion/catalogos-panel.component.html` |
| ~~CO-S11~~ | ~~Carga masiva de compromisos e hitos (plantilla, vista previa, validación).~~ | **Cerrado.** Se añadieron los tipos de importación «Compromisos» y «Hitos con sus compromisos» al asistente existente, con plantilla, vista previa, validación local y creación vía API; si el compromiso del hito no existe, se crea con los datos de la fila. | `angular/src/app/features/importacion/importacion.tipos.ts`, `angular/src/app/features/importacion/importacion.validar.ts`, `angular/src/app/features/importacion/importacion.service.ts`, `angular/src/app/features/importacion/importacion.spec.ts` |
| ~~CO-S12~~ | ~~Actualización de estados entre hitos y compromisos en ambos sentidos.~~ | **Cerrado.** El estado del compromiso se recalcula al crear, editar o anular hitos. Al cambiar manualmente el estado de un compromiso con hitos, la UI pregunta «¿Aplicar estado a todos los hitos registrados?» y la API propaga el estado según las reglas (abiertos, no desestimados o todos). | `lib/db/repos/commitments.ts`, `angular/src/app/features/compromisos/compromiso-panel.component.ts`, `angular/src/app/features/compromisos/compromiso-panel.component.html`, `angular/src/app/features/compromisos/compromiso.mapeo.ts`, `angular/src/app/features/compromisos/compromiso.mapeo.spec.ts` |

## Validación ejecutada

- `angular/`: `npm run typecheck` → OK.
- `angular/`: `npm run test:ci` → 34 archivos, 713 pruebas aprobadas.
- Raíz: `npm run test:lib` → 17 pruebas aprobadas.
- Se corrigió el helper de pruebas `compromiso.mapeo.spec.ts`, que ya fallaba en la línea base por campos nuevos del tipo `Compromiso`/`Hito`.

## Notas

- Los ítems complejos CO-C1 a CO-C7 no se implementaron, según lo indicado.
- La migración `migration/96_catalogos_compromisos.sql` es aditiva e idempotente; debe aplicarse en la base para que los catálogos nuevos de Administración y las etiquetas de prioridades/estados estén disponibles.
