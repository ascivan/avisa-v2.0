# Resultados de extracción OAIPCS

Documento generado a partir de los archivos de `scripts/productos/salida_oaipcs/`:
`estadisticas_globales.json`, `estadisticas_por_carpeta.csv`,
`estadisticas_por_sectorista.csv`, `dedup_network.json` y `dedup_edges.csv`.

## 1. Resumen ejecutivo

| Indicador | Valor |
|---|---:|
| Sectoristas detectados | 8 |
| Carpetas (meses) procesadas | 10 |
| PDFs útiles | 39 |
| Páginas totales | 3,050 |
| Páginas útiles | 2,526 |
| Páginas de ruido filtrado | 524 |
| % de ruido filtrado | 17.18 % |
| Reportes únicos extraídos | 434 |
| Reportes antes de deduplicar | 541 |
| Reportes duplicados eliminados | 107 |
| Clusters de duplicados | 45 |
| Tablas detectadas | 152 |
| Filas de tablas | 1,448 |
| Códigos de caso únicos | 44 |

Promedios por PDF: **11.1 reportes**, **64.8 páginas útiles** y **3.9 tablas**.

## 2. Metodología

- **Extracción**: se procesan los PDFs de cada carpeta mensual y se extraen reportes
  clasificados por categoría, tablas declaradas y metadatos (riesgo, región, código de caso).
- **Deduplicación**: red de similitud con umbrales `len_ratio_threshold = 0.85` y
  `sim_threshold = 0.88`. Se generaron 310 aristas y 45 clusters, reduciendo de 541 a
  434 reportes únicos (107 duplicados, ~19.8 %).
- **Filtrado de ruido**: se descartan páginas no informativas (portadas, anexos, etc.),
  quedando 2,526 de 3,050 páginas (17.18 % filtrado).

## 3. Distribución por categoría

| Categoría | Cantidad | % | Prom. palabras |
|---|---:|---:|---:|
| `reporte_rapido_intervencion` | 120 | 27.65 % | 2,227.5 |
| `alerta_temprana` | 105 | 24.19 % | 817.5 |
| `clima_social` | 104 | 23.96 % | 1,229.9 |
| `ayuda_memoria` | 43 | 9.91 % | 1,761.4 |
| `plan_accion_argumentario` | 25 | 5.76 % | 2,480.9 |
| `analisis_caso_percepciones` | 18 | 4.15 % | 1,950.9 |
| `matriz_o_ficha_caso` | 11 | 2.53 % | 672.9 |
| `otro_instrumento` | 7 | 1.61 % | 13.0 |
| `reporte_seguimiento` | 1 | 0.23 % | 293.0 |
| **Total** | **434** | **100 %** | — |

Las tres categorías principales (`reporte_rapido_intervencion`, `alerta_temprana` y
`clima_social`) concentran el **75.8 %** de los reportes.

## 4. Distribución por carpeta (mes)

| Carpeta | PDFs | Pág. totales | Pág. útiles | Reportes | Tablas | Filas |
|---|---:|---:|---:|---:|---:|---:|
| `1enero` | 4 | 280 | 236 | 23 | 12 | 131 |
| `2febrero` | 4 | 297 | 253 | 59 | 17 | 236 |
| `3marzo` | 4 | 262 | 216 | 46 | 22 | 269 |
| `4abril` | 3 | 181 | 146 | 32 | 12 | 152 |
| `5mayo` | 4 | 268 | 230 | 33 | 31 | 361 |
| `6junio` | 0 | 0 | 0 | 0 | 0 | 0 |
| `7julio` | 5 | 335 | 291 | 33 | 17 | 92 |
| `8agosto` | 3 | 231 | 82 | 26 | 6 | 20 |
| `9setiembre` | 4 | 296 | 246 | 35 | 14 | 62 |
| `10octubre` | 4 | 459 | 416 | 84 | 9 | 53 |
| `11noviembre` | 4 | 441 | 410 | 63 | 12 | 72 |
| **Total** | **39** | **3,050** | **2,526** | **434** | **152** | **1,448** |

Observaciones:

- `6junio` no contiene PDFs (carpeta vacía).
- `10octubre` es el mes con más reportes (84) y páginas útiles (416).
- `8agosto` presenta la menor proporción de páginas útiles (82/231 ≈ 35.5 %).
- `5mayo` concentra la mayor cantidad de tablas (31) y filas (361).

## 5. Distribución por sectorista

| Sectorista | Entregables | Meses computables | Pág. útiles | Reportes | Tablas | Filas | Rep./mes | Pág./mes | Tablas/mes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ANA DE LOS ANGELES ARENAS | 3 | 3 | 159 | 45 | 5 | 21 | 15.0 | 53.0 | 1.7 |
| ANDRE JIMENEZ | 8 | 8 | 643 | 76 | 55 | 752 | 9.5 | 80.4 | 6.9 |
| COMPLETO DANIEL VELA | 1 | 1 | 106 | 5 | 2 | 9 | 5.0 | 106.0 | 2.0 |
| ESTEBAN VIDAL | 8 | 8 | 379 | 103 | 19 | 177 | 12.9 | 47.4 | 2.4 |
| FREDDY LLANOS | 2 | 2 | 134 | 12 | 6 | 32 | 6.0 | 67.0 | 3.0 |
| IVAN ASCURRA | 6 | 6 | 331 | 89 | 17 | 76 | 14.8 | 55.2 | 2.8 |
| PEGGY CONTRERAS | 10 | 10 | 733 | 100 | 43 | 355 | 10.0 | 73.3 | 4.3 |
| PRIMER ENTREGABLE ESTEBAN VIDAL | 1 | 1 | 41 | 4 | 5 | 26 | 4.0 | 41.0 | 5.0 |
| **Total** | **39** | **39** | **2,526** | **434** | **152** | **1,448** | — | — | — |

Observaciones:

- **PEGGY CONTRERAS** es quien más entregables (10), páginas útiles (733) y tablas (43) aporta.
- **ESTEBAN VIDAL** lidera en reportes (103), seguido de PEGGY CONTRERAS (100) e IVAN ASCURRA (89).
- **ANDRE JIMENEZ** destaca en filas de tablas (752) y promedio de tablas por mes (6.9).
- Dos entradas parecen ser artefactos de parseo del nombre de archivo y deberían
  unificarse: `COMPLETO DANIEL VELA` y `PRIMER ENTREGABLE ESTEBAN VIDAL`
  (esta última probablemente pertenece a ESTEBAN VIDAL).
- Varios sectoristas tienen entregables sin mes identificable (`entregables_sin_mes`):
  ANA DE LOS ANGELES ARENAS (1), ANDRE JIMENEZ (1), ESTEBAN VIDAL (1) y PEGGY CONTRERAS (1).

## 6. Niveles de riesgo

| Nivel | Menciones |
|---|---:|
| MEDIO | 60 |
| BAJO | 49 |
| ALTO | 48 |
| INTERMEDIO | 7 |
| INMINENTE | 6 |
| CRITICO | 6 |
| **Total** | **176** |

## 7. Regiones mencionadas

| Región | Menciones | Región | Menciones |
|---|---:|---|---:|
| LIMA | 147 | JUNIN | 21 |
| PIURA | 104 | SAN MARTIN | 13 |
| CALLAO | 89 | UCAYALI | 12 |
| AREQUIPA | 81 | AMAZONAS | 10 |
| MOQUEGUA | 80 | PASCO | 9 |
| TACNA | 56 | CUSCO | 9 |
| ICA | 56 | HUANUCO | 7 |
| TUMBES | 44 | CAJAMARCA | 7 |
| ANCASH | 42 | AYACUCHO | 6 |
| LAMBAYEQUE | 38 | APURIMAC | 5 |
| LA LIBERTAD | 37 | HUANCAVELICA | 3 |
| LORETO | 33 | MADRE DE DIOS | 3 |
| PUNO | 26 | | |

Total de menciones de región: **938** (un reporte puede mencionar varias regiones).

## 8. Deduplicación

| Métrica | Valor |
|---|---:|
| Reportes totales (antes) | 541 |
| Reportes únicos | 434 |
| Reportes duplicados | 107 |
| Clusters de duplicados | 45 |
| Aristas de la red | 310 |
| Umbral similitud | 0.88 |
| Umbral ratio de longitud | 0.85 |

Los duplicados provienen principalmente de reportes repetidos entre entregables de
distintos sectoristas y del mismo PDF (p. ej. `Caso 4 - Nacional`,
`Caso 5 - Nacional`, `Ayuda Memoria`, `Clima Social`).

## 9. Códigos de caso únicos (44)

```
CS-MI-REG-2019-20   CS-MI-REG-2019-21   CS-MI-REG-2019-22   CS-MI-REG-2019-32
CS-MI-REG-2020-22   CS-MI-REG-2020-23   CS-MI-REG-2025-30   CS-PA-INF-2017-26
CS-PA-INF-2017-29   CS-PA-INF-2017-31   CS-PA-INF-2020-03   CS-PA-INF-2023-18
CS-PA-INF-2025-02   CS-PA-INF-2025-05   CS-PA-REG-2019-13   CS-PA-REG-2019-14
CS-PA-REG-2019-17   CS-PA-REG-2019-18   CS-PA-REG-2019-23   CS-PA-REG-2019-24
CS-PA-REG-2019-25   CS-PA-REG-2020-06   CS-PA-REG-2020-31   CS-PA-REG-2021-11
CS-PA-REG-2021-12   CS-PA-REG-2022-15   CS-PA-REG-2022-16   CS-PA-REG-2024-01
CS-PA-REG-2024-08   CS-PA-REG-2024-11   CS-PA-REG-2024-16   CS-PA-REG-2024-17
CS-PA-REG-2025-04   CS-PA-REG-2025-07   CS-PA-REG-2025-10   CS-PA-REG-2026-09
CS-PA-SOC-2016-12   CS-PA-SOC-2016-13   CS-PA-SOC-2019-27   CS-PA-SOC-2019-28
CS-PA-SOC-2022-19   CS-PA-SOC-2022-20   CS-PA-SOC-2023-14   CS-PA-SOC-2023-15
```

## 10. Recomendaciones / puntos de atención

1. **Unificar alias de sectoristas**: corregir `COMPLETO DANIEL VELA` y
   `PRIMER ENTREGABLE ESTEBAN VIDAL` en el diccionario `ALIAS_SECTORISTA` de `stats.py`.
2. **Revisar entregables sin mes**: 4 entregables no tienen mes identificable en el nombre.
3. **Carpeta `6junio` vacía**: confirmar si falta cargar el entregable de ese mes.
4. **Revisar `8agosto`**: solo 82 de 231 páginas son útiles; verificar si el filtrado de
   ruido está descartando contenido válido o si el PDF tiene mucho material no informativo.
5. **Categoría `otro_instrumento`**: 7 reportes con promedio de 13 palabras, probablemente
   fragmentos o falsos positivos que conviene inspeccionar.
