# DEE-FEN Quality Report

Generated at: `2026-12-29T14:46:41`

Sources: `stage1_raw_docs.json`, `stage2_extractions.json`, `stage3_distritos_normalized.csv`, `stage3_report.json`

## Headline

2,974/3,030 expected districts resolved (98.15%); 2,974/2,994 extracted resolved (99.33%); 0/19 PDFs failed to download; 4/4 scanned PDFs OCR'd; 73 low-confidence rows (2.44%) + 36 missing (1.19% of expected) + 1 known false positive.

## 1. Links

| Metric | Value |
|---|---|
| Norm links total (unique `url_norma`) | 19 |
| Norm links ok (detail fetch / `pdf_urls` non-empty) | 19 |
| Norm links failed | 0 |
| PDF links total (unique) | 19 |
| PDF links downloaded ok | 19 |
| PDF links failed | 0 |
| Unable to download | 0 (0.00%) |
| PDF download logs total | 19 |
| PDF download status counts | ok=19 |
| FEN norms | 5 |
| Non-FEN rejected | 14 |

## 2. Districts

| Metric | Value |
|---|---|
| Districts expected | 3,030 |
| Districts extracted | 2,994 |
| Districts missing | 36 (1.19% of expected) |
| Districts resolved | 2,974 |
| Districts unresolved | 20 |
| Confianza alta / media / baja | 2,921 / 53 / 20 |
| Expected districts resolved % | 98.15% |
| Extracted districts resolved % | 99.33% |
| Known false positives | 1 |

### Expected count sources

| DS | Expected | Source |
|---|---|---|
| 155-2026-PCM | 22 | extracted count (no independent expected count in artifacts) |
| 158-2026-PCM | 904 | notas_calidad.anexo_158.distritos (OCR last line '19 122 904') |
| 149-2026-PCM | 1,380 | norma.conteo_esperado_texto |
| 140-2026-PCM | 707 | extracted count (no independent expected count in artifacts) |
| 139-2026-PCM | 17 | extracted count (no independent expected count in artifacts) |

### Known false positive

- `158-2026-PCM`: `CUSCO/URUBAMBA/ANTA` → `Cusco/Anta/Anta` (ubigeo `080301`, motivo `distrito unico (provincia corregida)`, confianza `media`). Expected: `Huancavelica/Acobamba/Anta`. Task description spells provincia as 'URUMBA'; artifact has 'URUBAMBA'. Should resolve to Huancavelica/Acobamba/Anta.

## 3. Data-missing

| Metric | Value |
|---|---|
| Missing districts | 36 (1.19% of expected) |
| Missing by DS | 158-2026-PCM=36 |
| Unresolved toponyms | 20 (0.67% of extracted) |
| Empty departamento after normalization | 3 |
| Empty provincia after normalization | 2 |
| Empty departamento / provincia before normalization | 37 / 58 |

### Unresolved toponyms by motivo

| Motivo | Count |
|---|---|
| ambiguo | 1 |
| distrito fuera del ubigeo | 1 |
| provincia fuera del ubigeo | 9 |
| sin coincidencia | 7 |
| sin provincia | 2 |

### Metadata completeness (5 FEN norms)

| Field | Present | Missing | Present % |
|---|---|---|---|
| fecha_publicacion | 5 | 0 | 100.00% |
| fecha_inicio_vigencia | 5 | 0 | 100.00% |
| plazo_dias | 5 | 0 | 100.00% |
| fecha_fin_vigencia | 5 | 0 | 100.00% |
| url_pdf_anexo | 5 | 0 | 100.00% |
| conteo_esperado_texto | 1 | 4 | 20.00% |
| ds_referenciado | 1 | 4 | 20.00% |

- `conteo_esperado_texto` present only for: 149-2026-PCM
- `ds_referenciado`: 139-2026-PCM -> 115-2026-PCM
- `fecha_verificada_elperuano`: 0/5 True (0.00%) — All FEN dates come from Gob.pe and are not verified against El Peruano; all 5 FEN norms require revision.
- `requiere_revision`: 5/5 True

#### Revision reasons

| DS | requiere_revision | motivo_revision |
|---|---|---|
| 155-2026-PCM | yes | Fecha proveniente de Gob.pe; verificar fecha exacta en El Peruano |
| 158-2026-PCM | yes | Fecha proveniente de Gob.pe; verificar fecha exacta en El Peruano; Extraído vía OCR: validar ortografía de nombres |
| 149-2026-PCM | yes | Fecha proveniente de Gob.pe; verificar fecha exacta en El Peruano |
| 140-2026-PCM | yes | Fecha proveniente de Gob.pe; verificar fecha exacta en El Peruano |
| 139-2026-PCM | yes | Fecha proveniente de Gob.pe; verificar fecha exacta en El Peruano |

| Full reason string | Count |
|---|---|
| Fecha proveniente de Gob.pe; verificar fecha exacta en El Peruano | 4 |
| Fecha proveniente de Gob.pe; verificar fecha exacta en El Peruano; Extraído vía OCR: validar ortografía de nombres | 1 |

## 4. Non-OCR'd

| Metric | Value |
|---|---|
| Scanned PDFs detected | 4 |
| Scanned PDFs OCR'd | 4 |
| Scanned PDFs not OCR'd | 0 |
| Scanned DS | 158-2026-PCM, 154-2026-PCM, 153-2026-PCM, 152-2026-PCM |
| FEN scanned PDFs | 1 |
| FEN scanned PDFs OCR'd | 1 |
| FEN scanned PDFs not OCR'd | 0 |
| Non-FEN scanned PDFs | 3 |
| OCR cache files (`raw_cache/ocr`) | 4 |
| PDFs with text available | 19/19 |

### OCR extraction quality for 158-2026-PCM

| Metric | Value |
|---|---|
| Expected | 904 |
| Extracted | 868 (96.02%) |
| Resolved | 848 (97.70% of extracted) |
| Unresolved | 20 |
| Confianza media | 53 |
| Confianza baja | 20 |
| Known false positives | 1 |

## 5. Low-quality extractions

| Metric | Value |
|---|---|
| Low-quality rows (media + baja) | 73 (2.44% of extracted) |
| Missing rows | 36 (1.19% of expected) |
| Known false positives | 1 |
| Fuzzy matches (parecido + truncado) | 33 (1.10% of extracted) |
| Fuzzy breakdown | parecido=30, truncado=3 |
| Fallback recovered | 520 (global=467, departamento=53) |
| OCR rows | 868 (28.99% of extracted) |

## 6. Per-DS table

| DS | Expected | Extracted | Missing | Resolved | Alta | Media | Baja | Metodo | OCR |
|---|---|---|---|---|---|---|---|---|---|
| 155-2026-PCM | 22 | 22 | 0 | 22 | 22 | 0 | 0 | pdf_table | no |
| 158-2026-PCM | 904 | 868 | 36 | 848 | 795 | 53 | 20 | pdf_ocr | yes |
| 149-2026-PCM | 1,380 | 1,380 | 0 | 1,380 | 1,380 | 0 | 0 | pdf_table | no |
| 140-2026-PCM | 707 | 707 | 0 | 707 | 707 | 0 | 0 | pdf_table | no |
| 139-2026-PCM | 17 | 17 | 0 | 17 | 17 | 0 | 0 | pdf_table | no |

## 7. Q&A self-check

**Q:** Do expected counts sum correctly?

**A:** Yes: 22 + 904 + 1380 + 707 + 17 = 3,030, matching the sum of per-DS expected counts in the per_ds table.

**Evidence:** per_ds table; districts.expected_sources

**Q:** Are download failures really 0?

**A:** Yes: stage2 has 19 pdf_download logs for 19 unique PDF URLs, all with status 'ok' (http_status 200); failed = 0.

**Evidence:** links.pdf_download_status_counts; stage1 pdf_urls

**Q:** Does 158 904-868=36 match?

**A:** Yes: anexo_158 reports 904 expected and 868 extracted, faltantes=36; per-DS missing for 158 is 36; total missing is 36 (all other DS missing 0).

**Evidence:** notas_calidad.anexo_158; per_ds

**Q:** Do alta+media+baja=2994?

**A:** Yes: 2,921 + 53 + 20 = 2,994, matching CSV rows (2,994); resolved 2,974 + unresolved 20 = 2,994.

**Evidence:** stage3_distritos_normalized.csv; stage3_report.totals

**Q:** Are all scanned PDFs OCR'd?

**A:** Yes: 4 docs have ocr_usado=True (158-2026-PCM, 154-2026-PCM, 153-2026-PCM, 152-2026-PCM), 4 OCR'd, 0 not OCR'd; raw_cache/ocr has 4 files and all 19/19 PDFs have pdf_text_available=True.

**Evidence:** stage2 results; raw_cache/ocr; pdf_text_available

## 8. Inconsistencies and notes

- Task description spells the known false positive as 'CUSCO/URUMBA/ANTA'; the artifact row is 'CUSCO/URUBAMBA/ANTA' (provincia_orig='URUBAMBA'). Detected by matching URUBAMBA/URUMBA + ANTA.
- Only 149-2026-PCM has norma.conteo_esperado_texto (1380). 158-2026-PCM expected=904 comes from notas_calidad.anexo_158 (OCR last line '19 122 904'); 155/140/139 have no independent expected count, so expected is set to extracted (22/707/17) and documented as such.
- fecha_verificada_elperuano is False for all 5 FEN norms (all 19 stage1 docs); dates come from Gob.pe and are not verified against El Peruano. All 5 FEN norms have requiere_revision=True.
- The known false positive (CUSCO/URUBAMBA/ANTA -> Cusco/Anta/Anta, ubigeo 080301) is counted as resolved and confianza=media, so it is included in 2,974 resolved and 53 media; it is reported separately as 1 known false positive.
- Persist stage (dee_fen.sqlite / distritos_dee_fen_todos.csv) deduplicates the primary key: the ANTA false positive collides with the legitimate CUSCO/ANTA/ANTA row, so 2,994 normalized rows become 2,993 unique districts (v_distritos_vigentes = 2,269).
- Expected counts for 155/140/139 were independently verified from the Anexo item numbers (max item 22/707/17) during Q&A, but those counts are not stored in the artifacts, so the report labels their source as 'extracted count'.
- stage3_report.totals reports empty_dep_before=37 / empty_prov_before=58 and empty_dep_after=3 / empty_prov_after=2; the report uses the after values (3/2) as requested.
- fallback_recovered (520 = 467 global + 53 departamento) is only in stage3_report.json; the CSV has no fallback_tipo column, so the report reads it from stage3_report.
- stage2 ocr_usado=True for 4 docs, but only 1 is FEN (158); the other 3 (154, 153, 152) are non-FEN rejected docs.
