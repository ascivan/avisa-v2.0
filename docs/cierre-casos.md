# Cierre RF-03 — Casos y Expediente Integral (C-S1 a C-S15)

Fecha: 2026-12-22

Alcance: modificaciones simples de la sección 2.3 del Documento de Modificaciones y de
`docs/clasificacion-modificaciones-avisa.md`. No se implementaron las complejas C-C1..C-C3.

## Tabla de cierre

| Código | Descripción | Estado | Archivos tocados |
|---|---|---|---|
| ~~C-S1~~ | ~~Listado: marca "Priorizado" en tarjetas y listado.~~ | cerrado | `angular/src/app/features/casos/casos.page.html` |
| ~~C-S2~~ | ~~Registro: si el nivel de riesgo es Alto, marcar automáticamente "Priorizado".~~ | cerrado | `lib/db/repos/cases.ts` |
| ~~C-S3~~ | ~~Registro/Edición: herencia en cascada hacia actores, organizaciones y compromisos (región por defecto).~~ | cerrado | `migration/98_casos_actores_region_agenda_2026_12_22.sql`, `lib/db/repos/cases.ts`, `angular/src/app/features/casos/vincular-actor.component.ts`, `angular/src/app/features/casos/vincular-actor.component.html`, `angular/src/app/features/casos/nudos-matriz.mapeo.ts`, `angular/src/app/features/casos/caso-detalle.page.html` |
| ~~C-S4~~ | ~~Registro: posición, rol y agenda del actor al vincularlo.~~ | cerrado | `migration/98_casos_actores_region_agenda_2026_12_22.sql`, `lib/db/repos/cases.ts`, `angular/src/app/features/casos/vincular-actor.component.ts`, `angular/src/app/features/casos/vincular-actor.component.html`, `angular/src/app/features/casos/nudos-matriz.mapeo.ts` |
| ~~C-S5~~ | ~~Editar: Historial de posiciones en el panel de relaciones.~~ | cerrado | `angular/src/app/features/casos/caso-detalle.page.ts` |
| ~~C-S6~~ | ~~Registro de hechos: marca "Crítico" (Sí/No), insignia y filtro.~~ | cerrado | `angular/src/app/features/casos/evento-panel.component.ts`, `angular/src/app/features/casos/evento-panel.component.html`, `angular/src/app/features/casos/caso-detalle.page.ts`, `angular/src/app/features/casos/caso-detalle.page.html` |
| ~~C-S7~~ | ~~Secciones reordenables y plegables (orden guardado y aplicado a impresión).~~ | cerrado | `angular/src/app/features/casos/caso-detalle.page.ts`, `angular/src/app/features/casos/caso-detalle.page.html` |
| ~~C-S8~~ | ~~Historial de posiciones defendidas (acordeón cronológico versionado).~~ | cerrado | `lib/db/repos/cases.ts`, `app/api/v1/cases/[code]/posiciones/route.ts`, `app/api/v1/cases/[code]/actores/[actorId]/route.ts`, `angular/src/app/features/casos/nudos-matriz.mapeo.ts`, `angular/src/app/features/casos/caso-detalle.page.ts`, `angular/src/app/features/casos/caso-detalle.page.html` |
| ~~C-S9~~ | ~~Imprimir: respetar el orden de secciones definido por el usuario.~~ | cerrado | `angular/src/app/features/casos/caso-detalle.page.ts`, `angular/src/app/features/casos/caso-detalle.page.html` |
| ~~C-S10~~ | ~~Consultar detalle: acceso a Historial de posiciones.~~ | cerrado | `angular/src/app/features/casos/caso-vista-previa.component.html` |
| C-S11 | Anular: anulación en cascada y acción "Restaurar". | ya estaba | `lib/db/repos/cases.ts`, `app/api/v1/cases/[code]/anular/route.ts`, `app/api/v1/cases/[code]/restaurar/route.ts`, `angular/src/app/features/casos/caso-detalle.page.html`, `migration/12_anulacion_y_secuencia.sql` |
| C-S12 | Archivar caso / Reabrir caso (máquina Abierto → Archivado → Anulado). | ya estaba | `angular/src/app/features/casos/caso-edicion.mapeo.ts`, `angular/src/app/features/casos/caso-detalle.page.ts`, `angular/src/app/features/casos/caso-detalle.page.html` |
| ~~C-S13~~ | ~~Exportar: Matriz del caso (Excel).~~ | cerrado | `app/api/v1/cases/[code]/matriz/xlsx/route.ts`, `angular/src/app/core/http/descargas.ts`, `angular/src/app/shared/ui/exportar-menu.component.ts`, `angular/src/app/shared/ui/exportar-menu.component.html`, `angular/src/app/features/casos/caso-detalle.page.html` |
| ~~C-S14~~ | ~~Exportar: trazabilidad con los 17 anexos de la Guía institucional.~~ | cerrado | `angular/src/app/features/exportaciones/exportaciones.page.ts`, `angular/src/app/features/exportaciones/exportaciones.page.html` |
| ~~C-S15~~ | ~~Extracción asistida con IA (modelo visual de referencia).~~ | cerrado | `angular/src/app/features/casos/extraccion-ia.component.ts`, `angular/src/app/features/casos/extraccion-ia.component.html`, `angular/src/app/features/casos/caso-detalle.page.ts`, `angular/src/app/features/casos/caso-detalle.page.html` |

## Notas de implementación

- **C-S2:** `createCase` y `updateCase` marcan `priorizado = true` cuando el riesgo es `Alto`, sin
  sobrescribir un `priorizado` explícito enviado en el mismo `PATCH`.
- **C-S3:** la región del vínculo actor-caso se hereda del caso (o «Nacional» si no hay región) y
  puede editarse antes de guardar. Los compromisos ya derivan su región del caso en
  `lib/db/repos/commitments.ts`.
- **C-S4:** se añadieron `rolEnCaso`, `region` y `agenda` al alta de vínculo; la posición ya existía.
  La migración 98 agrega `region` y `agenda` a `core.casos_actores` de forma aditiva (la 97 de otro frente también las incluye).
- **C-S7/C-S9:** el orden se guarda en preferencias del usuario bajo `columnasSeccionesCasos` y se
  aplica con `order` CSS; la impresión muestra las secciones colapsadas y respeta el orden.
- **C-S8:** el historial se construye desde `audit.cambios` (altas y actualizaciones de
  `core.casos_actores`), por lo que conserva las posturas previas sin crear una tabla paralela.
- **C-S13:** la matriz se genera en el servidor con `escribirXlsx` y se descarga desde el menú
  Exportar del expediente.
- **C-S14:** la matriz de verificación de los 17 anexos se muestra en la página de Exportaciones.
- **C-S15:** el flujo de dos pasos es un modelo visual de referencia con aviso permanente; no crea
  registros.

## Validación

- `angular/`: `npm run typecheck` — OK.
- `angular/`: `npm run test:ci` — 34 archivos, 713 pruebas OK.
- `angular/`: `npx ng test --watch=false --include='src/app/features/casos/**/*.spec.ts'` — 75/75 OK.
- Backend: `npx tsc --noEmit -p tsconfig.json` — OK.
