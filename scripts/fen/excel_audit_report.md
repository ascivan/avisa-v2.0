# Auditoría de la Matriz Excel DS 149 / DS 158 vs base DEE-FEN
Fuente auditada: `/home/diego/Descargas/Matriz_Declaratorias_Emergencia_DS149_DS158_2026.xlsx`
## Resumen ejecutivo
- Excel: **1774** filas, **1772** ubigeos únicos, **1** sin resolver, **1** ubigeo duplicado.
- Base (estándar de oro): DS 149 = **1380** ubigeos; DS 158 = **847** ubigeos + **20** sin resolver.
- **Filas de la base ausentes del Excel (149/158): 0.** El Excel es superconjunto en 158 (57 ubigeos extra, que cubren la brecha OCR de la base).
- **Defectos propios del Excel:** 1 fila no resuelta, 1 duplicado, 1 errata de nombre, y 1 fila 158 extra frente al resumen del anexo (905 vs 904).

## 1. Filas que faltan en el Excel
- Respecto a la base en el alcance 149/158: **0 filas faltan**.
- Fuera del alcance: el Excel no incluye DS 155 (22), DS 140 (707) ni DS 139 (17) = **746 distritos**, por diseño.

## 2. Filas del Excel mal parseadas
| N° | Departamento | Provincia | Distrito | Problema |
|---:|---|---|---|---|
| 985 | JUNIN | CHANCHAMAYO | SANGANI | No resuelve a ubigeo (no existe en INEI 2025; también es ítem 514 del anexo 158) |
| 1090, 1091 | JUNIN | YAULI | CHACAPALCA / CHACAPALPA | Ubigeo 120802 duplicado: dos filas con banderas partidas (debería ser una sola fila AMBOS) |
| 1090 | JUNIN | YAULI | CHACAPALCA | Errata: debería ser CHACAPALPA (120802) |

Notas benignas: `SANTA CRUZ DE TOLEDO` (N° 571) solo parece distinto porque el INEI 2025 trae `Santa Cruz de Toled` truncado; `QUISQUI (KICHKI)` (N° 895) es alias de `Quisqui`.

## 3. Q&A inverso por etapa

### stage1_scrape
**Q:** ¿El Excel cubre los mismos DS que nuestra base?

**A:** Sí para DS 149 y DS 158 (los dos únicos del alcance del Excel). No incluye DS 155 (22), 140 (707) ni 139 (17), por diseño (es una matriz 149/158).
**Q:** ¿Los conteos de cabecera coinciden con la base?

**A:** DS 149: Excel 1380 filas = base 1380 ubigeos (coincide). DS 158: Excel 905 filas / 904 ubigeos únicos vs base 847 ubigeos (Excel es superconjunto; ver etapa 2).

### stage2_extract_ocr
**Q:** ¿El Excel recupera los distritos que nuestra base perdió por OCR en DS 158?

**A:** Sí. El Excel tiene 57 ubigeos 158 que la base no tiene: 45 están en la base solo en 149, 9 en otras normas de la base (140/155/139) y 3 no están en la base en absoluto. Corresponden a los 36 faltantes OCR + 20 no resueltos + 1 duplicado ANTA.
**Q:** ¿El Excel tiene distritos 158 que no existen en el anexo?

**A:** No se detectaron: los 57 ubigeos extra se explican por la brecha OCR de la base. El Excel tiene 1 fila no resuelta (SANGANI) y 1 duplicado (CHACAPALPA) que sí son defectos propios.

### stage3_parse_toponym
**Q:** ¿Cuántas filas del Excel resuelven a un ubigeo válido?

**A:** 1772/1774 (99.89%). 1 no resuelve (SANGANI) y hay 1 ubigeo duplicado (120802 CHACAPALPA).
**Q:** ¿Hay nombres mal escritos o provincias incorrectas?

**A:** Provincias: 0 no exactas. Nombres: 3 'parecido' (2 benignos: SANTA CRUZ DE TOLEDO por truncamiento del INEI y QUISQUI (KICHKI) por alias; 1 errata: CHACAPALCA→Chacapalpa). Departamento: 4 filas de Callao usan 'PROVINCIA CONSTITUCIONAL DEL CALLAO' (variante válida).
**Q:** ¿La columna 'Condición de declaratorias' es coherente con las banderas?

**A:** Sí: 0 discrepancias entre condición y banderas. Frente a nuestra columna temática hay 56 discrepancias: 54 son Excel 158=SI donde la base no tiene 158 (brecha conocida de la base) y 2 son el duplicado 120802 partido en dos filas (debería ser AMBOS).

### stage4_quality
**Q:** ¿Qué filas faltan en el Excel respecto a la base?

**A:** 0 en el alcance 149/158. La base no tiene ningún ubigeo 149 o 158 ausente del Excel. Fuera del alcance, el Excel no incluye 746 distritos de DS 155/140/139.
**Q:** ¿Qué filas del Excel están mal parseadas?

**A:** 1 no resuelta (N° 985 JUNIN/CHANCHAMAYO/SANGANI, si existe), 1 duplicado (N° 1090/1091 JUNIN/YAULI/CHACAPALCA y CHACAPALPA, mismo ubigeo 120802 con banderas partidas), 1 errata (CHACAPALCA) y 1 fila 158 extra frente al resumen del anexo (905 filas 158 = 904 ubigeos únicos + SANGANI; el anexo declara 904 distritos y SANGANI es su ítem 514).
**Q:** ¿El resumen departamental es confiable?

**A:** Es consistente con la matriz (0 discrepancias por departamento), pero sus totales heredan el duplicado y el no resuelto: 1,774 filas = 1,772 ubigeos únicos + 1 no resuelto + 1 duplicado; 158=905 filas = 904 ubigeos únicos + 1 no resuelto.

## 4. Resumen departamental
- Discrepancias resumen vs matriz: **0**.
- Fila TOTAL NACIONAL: [('TOTAL NACIONAL', 1774, 1380, 905, 869, 394, 511)].
- El resumen es consistente con la matriz, pero hereda el duplicado y el no resuelto (1,774 filas = 1,772 ubigeos + 1 no resuelto + 1 duplicado; 158=905 = 904 ubigeos + 1 no resuelto).

## 5. Brecha 158 Excel vs base por departamento
| Departamento | Excel 158 | Base 158 | Diferencia |
|---|---:|---:|---:|
| ANCASH | 38 | 33 | +5 |
| APURIMAC | 85 | 83 | +2 |
| AREQUIPA | 42 | 38 | +4 |
| AYACUCHO | 83 | 79 | +4 |
| CUSCO | 116 | 112 | +4 |
| HUANCAVELICA | 73 | 64 | +9 |
| HUANUCO | 71 | 68 | +3 |
| JUNIN | 113 | 107 | +6 |
| LA LIBERTAD | 20 | 18 | +2 |
| LIMA | 2 | 1 | +1 |
| LORETO | 29 | 25 | +4 |
| MOQUEGUA | 17 | 16 | +1 |
| PASCO | 29 | 24 | +5 |
| PUNO | 110 | 106 | +4 |
| SAN MARTIN | 32 | 31 | +1 |
| TACNA | 28 | 27 | +1 |
| UCAYALI | 9 | 8 | +1 |
