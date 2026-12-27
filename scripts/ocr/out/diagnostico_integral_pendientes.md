# Diagnóstico Integral de Pendientes — AVISA-PRODUCE
- **Fecha de ejecución:** `2026-12-10 18:57:46.570516+00:00`
- **Base de datos:** `avisa` (usuario `neondb_owner`)

## 1. Estado de insumos locales en `out/`
| Archivo | Estado | Filas / Tamaño |
| :--- | :---: | :--- |
| `casos_actores_perdidos.csv` | **Faltante** | — |
| `historicos_diferidos.csv` | **Faltante** | — |
| `alertas_diferidas.csv` | **Faltante** | — |
| `caso_demandas_diferidas.csv` | **Faltante** | — |
| `fk_requieren_unique.csv` | **Faltante** | — |
| `fk_sql/activate_fks.sql` | **Faltante** | — |
| `acta_dry_run.json` | Presente | 52675 bytes |
| `diagnostico_item15_grupos_ambiguos.json` | Presente | 2492 bytes |
| `reporte_items_19_20_21.json` | Presente | 33477 bytes |

## 2. Resumen de bloqueos técnicos y remediación mecánica (Fases I - II)
- **Ítem 2 (`codigo_legado`):** 9 casos con `codigo_legado IS NULL`.
- **Ítem 5 (Event trigger anti-`DROP COLUMN`):** No creado aún.
- **Ítem 7 (Demandas heredables desde alertas):** 2 demandas listas para propagar `caso_id`.
- **Ítem 8 (`cat_estados_caso`):** IDs actuales = `[1, 3, 4]`.
- **Ítem 10a (`ACT-003`):** No existe en `core.actores` (pendiente de alta).
- **Ítem 10b (Casos históricos `CS-PA-*` sin actores):** 17 casos.
- **Ítem 12 (`core.anulaciones`):** 0 filas en catálogo; **25 registros huérfanos** distribuidos en `{'core.casos': 1, 'core.alertas_tempranas': 2, 'core.demandas': 2, 'core.compromisos': 3, 'core.hitos_compromiso': 4, 'core.documentos': 12, 'core.caso_cronologia': 1}`.

## 3. Resumen de Entity Resolution, Territorio y Semántica (Fase III)
- **Ítem 13 (Alertas con JSON incompleto):** 5 sin acciones, 3 sin riesgos, 3 sin `situacion_actual`.
- **Ítem 14 (Alertas con ubigeo incompleto):** 44 alertas (2 sin `region_id`).
- **Ítem 15 (Homónimos deterministas `1 activo + N inactivos`):** 50 grupos.
- **Ítem 15c (Homónimos ambiguos con normalización de tildes):** 4 grupos (`['ampa paita', 'luis diaz', 'ospas de la zona', 'ospas del litoral nacional']`).
- **Ítem 15b (Organizaciones activas sin representante anclado):** 183 totales (96 sin vínculos en casos/alertas/capacitaciones).
- **Ítem 15 (Posibles personas tipificadas como `organizacion`):** 164 registros.
- **Ítem 16 (Reconciliación semántica):** 72 demandas huérfanas y 43 compromisos activos sin `demanda_id`.

## 4. Validación Institucional, Cascada y Gobernanza PII (Fases IV - V)
- **Ítem 20 (Responsables):** 56 compromisos sin punto focal (56 con `unidad_responsable_id = 1`); 118 hitos sin responsable.
- **Ítems 22-23 (Cascada de anulación):** Trigger `trg_cascada_anulacion_hijos` = Pendiente; hijos activos en casos anulados = alertas:0, demandas:1, compromisos:0.
- **Ítems 24-25 (PII):** Columnas detectadas en `core.actores` = `['telefono_contacto']`.
- **Ítem 26 (`legacy.log_accesos`):** Privilegios actuales = `['DELETE', 'INSERT', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']`.
