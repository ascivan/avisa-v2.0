# Cierre de modificaciones — RF-02 Alertas Tempranas (AT-S1 a AT-S12)

Fecha: 2026-12-22
Alcance: ítems simples de la sección 2.2 (RF-02) según `docs/clasificacion-modificaciones-avisa.md`.
No se implementaron los ítems complejos AT-C1, AT-C2 ni AT-C3.

## Resultado por ítem

| Código | Descripción | Estado | Archivos tocados |
| --- | --- | --- | --- |
| ~~AT-S1~~ | ~~Listado: marca "Priorizado".~~ | cerrado | `angular/src/app/features/alertas/alertas.page.html`, `angular/src/app/features/alertas/alertas.page.ts`, `angular/src/app/features/alertas/alerta-panel.component.html`, `angular/src/app/features/alertas/alerta-panel.component.ts`, `angular/src/app/features/alertas/alerta.mapeo.ts`, `lib/db/repos/alerts.ts` |
| ~~AT-S2~~ | ~~Listado: filtros Distrito (buscador INEI) y Región (con "Nacional").~~ | cerrado | `angular/src/app/features/alertas/alertas.page.html`, `angular/src/app/features/alertas/alertas.page.ts`, `app/api/v1/alerts/route.ts`, `lib/db/repos/alerts.ts`, `app/api/v1/export/alertas/route.ts` |
| AT-S3 | Listado: filtros activos persistidos en la URL. | ya estaba | `angular/src/app/features/alertas/alertas.page.ts` (se amplió la URL con `region`, `distrito` y `anulados`) |
| AT-S4 | Enlace directo para abrir el panel de nueva alerta. | ya estaba | `angular/src/app/features/alertas/alertas.page.ts` (`?registrar=alerta`) |
| AT-S5 | Anular: acción masiva "Eliminar (N)". | ya estaba | `angular/src/app/shared/ui/barra-seleccion.component.ts` |
| AT-S6 | Anular: acción "Restaurar" sobre registros anulados. | ya estaba | `angular/src/app/features/archivo/archivo.page.ts` (pestaña Alertas); se añadió también en el listado de alertas: `alertas.page.ts`, `alertas.page.html`, `acciones-fila.component.ts` |
| ~~AT-S7~~ | ~~Listado: selector "Archivo (Activas)" para incluir anulados.~~ | cerrado | `angular/src/app/features/alertas/alertas.page.html`, `angular/src/app/features/alertas/alertas.page.ts` |
| ~~AT-S8~~ | ~~Exportar: columnas del reporte (código, título, estado, riesgo, región, provincia, distrito, fecha de reporte, última modificación, código del caso vinculado, último revisor).~~ | cerrado | `app/api/v1/export/alertas/route.ts` |
| ~~AT-S9~~ | ~~Registro/Edición: herencia de la región del caso y aviso transitorio de 4 s.~~ | cerrado | `angular/src/app/features/alertas/alerta-panel.component.ts`, `angular/src/app/features/alertas/alerta-panel.component.html`, `angular/src/app/features/alertas/alertas.page.ts` |
| ~~AT-S10~~ | ~~Registro: catálogo de Prioridad (4 filas) y priorización automática si riesgo Alto.~~ | cerrado | `angular/src/app/features/alertas/alerta.mapeo.ts`, `angular/src/app/features/alertas/alerta-panel.component.ts`, `angular/src/app/features/alertas/alerta-panel.component.html`, `angular/src/app/features/alertas/alertas.page.ts`, `lib/db/repos/alerts.ts` |
| ~~AT-S11~~ | ~~Revisión/Aprobación: regla de visibilidad (no difundir sin aprobación de Dirección).~~ | cerrado | `angular/src/app/features/alertas/alerta.mapeo.ts`, `angular/src/app/features/alertas/alertas.page.ts`, `angular/src/app/features/alertas/alerta-panel.component.ts`, `angular/src/app/features/alertas/alerta-panel.component.html`, `lib/db/repos/alerts-whatsapp.ts`, `app/api/v1/alerts/[id]/whatsapp/route.ts` |
| ~~AT-S12~~ | ~~WhatsApp: control de costos (tope configurable).~~ | cerrado | `lib/db/repos/alerts-whatsapp.ts`, `app/api/v1/alerts/whatsapp/cuota/route.ts`, `app/api/v1/alerts/[id]/whatsapp/route.ts`, `angular/src/app/features/alertas/alerta.mapeo.ts`, `angular/src/app/features/alertas/alertas.page.ts`, `angular/src/app/features/alertas/alertas.page.html`, `angular/src/app/features/alertas/alerta-whatsapp.component.ts` |

## Notas de implementación

- **AT-S1 / AT-S10:** la API expone `priorizado` derivado de riesgo `Alto` o prioridad `Crítica inmediata`. En alta y edición, si el riesgo es `Alto`, la API fija automáticamente la prioridad en `Crítica inmediata`; el formulario también lo refleja. El catálogo visible usa las cuatro filas existentes de `core.cat_prioridades_alerta` (Crítica, Alta, Media y Seguimiento) con su plazo y destinatario.
- **AT-S2:** el filtro `region` acepta el nombre de una región o `Nacional` (filtra por alcance nacional). El filtro de distrito reutiliza `distritoId` y el buscador territorial INEI.
- **AT-S7:** el selector «Archivo (Activas)» ahora ofrece Activas, Archivadas y Anuladas; la opción Anuladas sólo se muestra a perfiles con permiso de anulación/restauración de alertas.
- **AT-S9:** al vincular un caso se hereda su región si el usuario no la editó a mano; si la región resultante difiere de la del caso se muestra un aviso transitorio de 4 segundos.
- **AT-S11:** la difusión por mensajería se bloquea en la interfaz y en la API (`POST /api/v1/alerts/{id}/whatsapp`) cuando la alerta no tiene aprobación de la Dirección. El gate G21 de la base ya rechazaba cambios de visibilidad sin firmas.
- **AT-S12:** el tope se configura en `core.configuracion` con la clave `alertas.whatsapp.tope_mensajes` (número de mensajes por mes; ausente o 0 = sin tope). El consumo del mes se guarda en `alertas.whatsapp.consumo`. La cuota se consulta con `GET /api/v1/alerts/whatsapp/cuota` y se registra con `POST /api/v1/alerts/{id}/whatsapp`.

## Validación

- `cd angular && npm run typecheck`: OK.
- `cd angular && npm run test:ci`: OK — 34 archivos de test, 713 tests aprobados.
- `cd angular && npx ng test --watch=false --include='src/app/features/alertas/*.spec.ts'`: OK — 2 archivos, 80 tests aprobados.
