# Validación de compromisos (plazo de 24 h)

Bandeja de validación de compromisos por el área responsable, con plazo de
24 horas desde el registro (`core.compromisos.created_at`).

## Base de datos

Migración `migration/110_validacion_compromisos.sql` (aplicada a Neon):

- `validacion_estado`: `PENDIENTE` (por defecto) · `VALIDADO` · `OBSERVADO`.
- `validacion_limite`: `created_at + 24 h`; un trigger lo fija en los
  compromisos nuevos y la migración lo rellenó en los existentes.
- `validacion_respondida_en`, `validacion_resultado`,
  `validacion_observacion`, `validacion_usuario_id`.

## API

- `GET /api/v1/commitments/validacion`
  - Filtros: `estado` (`pendiente` · `vencida` · `validado` · `observado` ·
    `todas`), `unidad` (siglas), `q`, `pagina`/`page`, `tamano`/`pageSize`.
  - Devuelve `elementos`, `total`, `conteos`, `unidades` y `generadoEn`.
  - Cada elemento trae `fueraDePlazo` y `etiquetaEstado`:
    «Por validar · fuera de plazo» cuando pasaron 24 h sin respuesta.
- `PATCH /api/v1/commitments/validacion`
  - Cuerpo: `{ id, estado: "VALIDADO" | "OBSERVADO", resultado, observacion? }`.
  - Sólo `sectorista` (o `administrador`) puede registrar; el resto recibe 403.
  - Actualiza `es_validado_humano` y se audita en `audit.cambios`.
- `GET /api/v1/commitments/validacion/recordatorios`
  - Estructura de pendientes agrupados por área, con el límite de 24 h.
- `GET /api/v1/commitments/validacion/reporte-mensual?anio=2026&mes=12`
  - Totales y desglose por área de los compromisos registrados en el mes
    (hora de Lima). Sin parámetros usa el mes actual.

## Limitación de recordatorios y reporte mensual

El proyecto **no tiene tarea programada (cron)** ni un correo de destinatario
por área en `core.cat_unidades_organicas`. Por eso:

- Los endpoints de recordatorios y reporte mensual son de **solo lectura** y
  devuelven `envioAutomatico: false` con el campo `limitacion`.
- No se envían correos ni se marcan envíos como realizados.
- Para activar el envío automático haría falta un scheduler que invoque los
  endpoints y una fuente de destinatarios por área (no existe hoy en la base).

## SPA

- Ruta `/compromisos/validacion` (`angular/src/app/features/compromisos/validacion.page.*`).
- Entrada «Validación de compromisos» en el menú del shell (grupo SEGUIMIENTO).
- El botón «Registrar resultado» sólo se muestra a `sectorista`/`administrador`.
