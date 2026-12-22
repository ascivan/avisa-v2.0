# Cierre de modificaciones — Requerimientos Transversales (T-S1 a T-S6)

Fecha: 2026-12-22
Alcance: ítems simples de la sección 2.5 (Requerimientos Transversales) según `docs/clasificacion-modificaciones-avisa.md`.
No se implementaron los ítems complejos T-C1, T-C2 ni T-C3. No se editó `docs/Documento de Modificaciones - Proyecto AVISA.md`.

## Resultado por ítem

| Código | Descripción | Estado | Archivos tocados |
| --- | --- | --- | --- |
| ~~T-S1~~ | ~~Filtro de Región en listados de Actores, Organizaciones/Instituciones y Alertas.~~ | cerrado | `angular/src/app/features/directorio/organizaciones.page.ts`, `angular/src/app/features/directorio/organizaciones.page.html`, `angular/src/app/features/directorio/organizacion.mapeo.ts`, `lib/db/repos/organizaciones.ts`, `app/api/v1/organizaciones/route.ts`; Actores y Alertas ya contaban con el filtro (se normalizó el tratamiento de `Nacional` en `lib/db/repos/actors.ts`, `lib/db/repos/alerts.ts`, `app/api/v1/alerts/route.ts`) |
| T-S2 | Marca "Priorizado" unificada (badge, filtro y orden en listados). | no implementado + motivo (parcial) | Se amplió a Organizaciones: `angular/src/app/features/directorio/organizaciones.page.ts`, `organizaciones.page.html`, `organizacion.mapeo.ts`, `lib/db/repos/organizaciones.ts`, `app/api/v1/organizaciones/route.ts`. Casos, Alertas y Actores ya tienen badge/columna `priorizado`; faltan Compromisos y Espacios de diálogo (sin columna en el modelo), filtro/orden en Casos/Alertas/Actores y la distinción automática/manual. |
| T-S3 | Sugerencias de coincidencia (ámbito territorial del caso). | no implementado + motivo (parcial) | Se acotó la búsqueda/aviso de coincidencias a la región del caso o de la ficha: `angular/src/app/features/casos/vincular-actor.component.ts`, `angular/src/app/features/casos/vincular-actor.component.html`, `angular/src/app/features/directorio/actor-panel-alta.component.ts`. Ya existían avisos de duplicados y búsqueda en el directorio; falta el desplegable de sugerencias y la priorización de participantes de sesiones anteriores del mismo espacio. |
| ~~T-S4~~ | ~~Ayudas contextuales desactivables (ventanas emergentes y mensajes incrustados).~~ | cerrado | `angular/src/app/core/ayudas/ayudas.service.ts`, `angular/src/app/shared/ui/ayuda-columna.component.ts`, `angular/src/app/app.config.ts`, `angular/src/app/features/preferencias/preferencias.page.ts`, `angular/src/app/features/preferencias/preferencias.page.html`, `angular/src/app/features/importacion/importar-panel.component.ts`, `angular/src/app/features/importacion/importar-panel.component.html`, `angular/src/styles/global.css` |
| ~~T-S5~~ | ~~Módulos fuera de alcance (retirar del menú lateral: Panorama territorial, Clima social, Reuniones, Resultados, Documentos independiente y Locales/Mapa).~~ | cerrado | `angular/src/app/layouts/shell/shell.component.ts` |
| T-S6 | Política documental única (documento tipado con clasificación y auditoría). | no implementado + motivo | Los adjuntos de AACC siguen usando `core.adjunto` y no se registran como documentos tipados en `core.documentos`; implementarlo exige migración/modelo documental, herencia de clasificación y auditoría de accesos, fuera de un cambio mínimo de interfaz. |

## Notas de implementación

- **T-S1:** el filtro `region` de Organizaciones se añadió en la API (`GET /api/v1/organizaciones`) y en la vista; `Nacional` filtra las organizaciones sin región. En Actores y Alertas el filtro ya existía y se mantuvo la opción `Nacional` (en Actores, `region_id is null`; en Alertas, alcance nacional). El filtro de Distrito de Alertas ya estaba implementado.
- **T-S2:** la extensión a Organizaciones reutiliza `core.actores.priorizado` (la organización hereda la marca de su actor colectivo) y añade badge, filtro y columna ordenable. No se creó una columna nueva para Compromisos ni Espacios de diálogo.
- **T-S3:** en `VincularActorComponent` la búsqueda en `/v1/actors` envía `region` cuando la región del caso no es `Nacional`; en el alta de actor el aviso de duplicados usa la región seleccionada en el formulario. No se implementó la priorización de participantes de sesiones anteriores.
- **T-S4:** `AyudasService` persiste dos preferencias independientes en `localStorage` (`avisa-ayuda-ventanas`, `avisa-ayuda-mensajes`) y marca `data-ayudas-ventanas` / `data-ayudas-mensajes` en `<html>`. `AyudaColumnaComponent` muestra el popover tras 1 s de hover o foco sobre cada columna de las plantillas de carga masiva. La hoja global oculta los mensajes incrustados instructivos cuando `data-ayudas-mensajes="off"`.
- **T-S5:** las seis entradas quedaron con `oculto: true` en `ENLACES_NAV`; las rutas siguen vivas para enlaces directos, pero dejan de mostrarse en la barra lateral.

## Validación

- `cd angular && npm run typecheck`: OK.
- `cd angular && npm run test:ci`: OK — 34 archivos de test, 713 tests aprobados.
