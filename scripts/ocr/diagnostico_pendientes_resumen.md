# Diagnóstico de pendientes — AVISA-PRODUCE
_Generado: 2026-12-10T07:46:48.715749+00:00_

| Ítem | Estado | Resumen |
|---|---|---|
| Ítem 1 | ✅ RESUELTO | No existen en core.casos. El borrado ya ocurrió o nunca llegaron a persistirse con ese codigo_caso. |
| Ítem 2 | 🧭 REQUIERE_DECISION_HUMANA | presentes=5/5, anulados_todos=True, huérfanos=5. Reasignar cualquier fila huérfana al caso semilla y asegurar que los 5 registros… |
| Ítem 5 | 🟡 PARCIAL | Las 4 vistas siguen operativas y las 9 columnas críticas siguen presentes, pero no existe ningún event trigger DDL activo que… |
| Ítem 8 | ⚠️ PENDIENTE | id=2 sigue sin existir. Es una decisión de negocio abierta: documentarlo formalmente como 'hueco intencional' o insertar… |
| Ítem 9 | ⚠️ PENDIENTE | Pendiente(s): AT-2026-48-bis sigue sin caso_id; AT-2026-48-bis sigue con 0 actores vinculados; AT-2026-49-bis sigue con 0 actores… |
| Ítem 10 | 🧭 REQUIERE_DECISION_HUMANA | ACT-003 sigue ausente de core.actores: las filas que lo referenciaban requieren decisión humana (dar de alta el actor desde el… |
| Ítem 11 | ⚠️ PENDIENTE | chk_adjunto_entidad_tipo NO incluye ('caso','compromiso','reunion') todavía (definición actual: CHECK (((entidad_tipo IS NULL) OR… |
| Ítem 12 | ⚠️ PENDIENTE | 0/11 FKs de anulacion_id están activas (total FKs en core/territorio: 335). Faltan activar las FKs marcadas como… |
| Ítem 13 | ⛔ BLOQUEADO_FALTA_INSUMO | Siguen sin JSON completo: ['AT-2026-38', 'AT-2026-91', 'AT-2026-92', 'AT-2026-93']. De ellas, ['AT-2026-91', 'AT-2026-92',… |
| Ítem 15 | ⚠️ PENDIENTE | Todavía hay 50 grupo(s) con el patrón simple '1 registro activo + N inactivos con el mismo nombre' sin fusionar en la BD real… |
| Ítem 19/20 | ❓ NO_VERIFICABLE | Una o más consultas de hitos/compromisos fallaron; revisar las métricas. |
| Ítem 21 | ⚠️ PENDIENTE | De 21 mesas, vacíos operativos por campo: {'link_evidencia': 19, 'fecha_instalacion': 18, 'prorrogas_modificatorias': 12,… |
| Ítem 22 | 🧭 REQUIERE_DECISION_HUMANA | core.anulaciones existe (0 filas), pero aún no está enlazada sistemáticamente por FKs (ver Ítem 12). SIGUEN activos sobre casos… |
| Ítem 23 | ⚠️ PENDIENTE | No se encontró ningún trigger de cascada para anulaciones en el esquema core (44 triggers activos en total, ninguno coincide).… |
| Ítem 24/25 | ⚠️ PENDIENTE | core.actores: 163 email(s) y 3 teléfono(s) siguen en texto plano. core.actor_datos_personales (existe=True): columnas planas con… |
| Ítem 26 | ⚠️ PENDIENTE | Tablas de auditoría presentes: {'audit.cambios': True, 'audit.datos_personales_acceso': True, 'audit.descargas': True,… |

## ✅ Ítem 1 — Casos de prueba CS-2026-0024/0025
**Estado:** RESUELTO

**Decisión sugerida:** No existen en core.casos. El borrado ya ocurrió o nunca llegaron a persistirse con ese codigo_caso.

<details><summary>Métricas crudas</summary>

```json
{
  "casos_encontrados": 0
}
```
</details>

## 🧭 Ítem 2 — Integridad del merge Fase 5.2 (5 duplicados → semilla)
**Estado:** REQUIERE_DECISION_HUMANA

**Decisión sugerida:** presentes=5/5, anulados_todos=True, huérfanos=5. Reasignar cualquier fila huérfana al caso semilla y asegurar que los 5 registros queden anulados antes de cerrar el Ítem 2.

<details><summary>Métricas crudas</summary>

```json
{
  "duplicados_actuales": [
    {
      "id": "f12bb9cc-88c1-44b6-80ac-b1c1002ee450",
      "codigo_caso": "CS-PRODUCE-2026-021",
      "codigo_legado": null,
      "estado_id": 4,
      "anulado_en": "2026-12-09 23:48:52.457753+00:00",
      "motivo_anulacion": "Duplicado de carga Fase 5.2 consolidado en caso maestro CS-2024-0005 (7d30cb36-46aa-4b78-90ac-0ac79b013f9e)."
    },
    {
      "id": "e1eccf96-1d2b-4495-86fc-6b135c1a31f2",
      "codigo_caso": "CS-PRODUCE-2026-026",
      "codigo_legado": null,
      "estado_id": 4,
      "anulado_en": "2026-12-09 23:48:52.457753+00:00",
      "motivo_anulacion": "Duplicado de carga Fase 5.2 consolidado en caso maestro CS-2026-0006 (0abe46a6-1402-4f38-8e0a-6e25ed5437a7)."
    },
    {
      "id": "0d1ed402-1e3f-4c4e-92d8-4ef5d748ca14",
      "codigo_caso": "CS-PRODUCE-2026-030",
      "codigo_legado": null,
      "estado_id": 4,
      "anulado_en": "2026-12-09 23:48:52.457753+00:00",
      "motivo_anulacion": "Duplicado de carga Fase 5.2 consolidado en caso maestro CS-2026-0015 (5230ec2a-debf-4dab-a856-a3a0e0a9281d)."
    },
    {
      "id": "14254302-ac56-4f60-b0cb-2ac1abda4b55",
      "codigo_caso": "CS-PRODUCE-2026-033",
      "codigo_legado": null,
      "estado_id": 4,
      "anulado_en": "2026-12-09 23:48:52.457753+00:00",
      "motivo_anulacion": "Duplicado de carga Fase 5.2 consolidado en caso maestro CS-2026-0010 (39c091af-b98b-4a38-aa17-8914923560cd)."
    },
    {
      "id": "a769b893-4b9b-43d8-a4f0-897baf0267a6",
      "codigo_caso": "CS-PRODUCE-2026-035",
      "codigo_legado": null,
      "estado_id": 4,
      "anulado_en": "2026-12-09 23:48:52.457753+00:00",
      "motivo_anulacion": "Duplicado de carga Fase 5.2 consolidado en caso maestro CS-2026-0009 (807971bd-733a-4aa2-aa67-5f56a5e0a3cf)."
    }
  ],
  "huerfanos_por_tabla": {
    "core.caso_estado_historial.caso_id": 5
  },
  "todos_presentes": true,
  "anulados_todos": true
}
```
</details>

## 🟡 Ítem 5 — Blindaje de columnas 100% NULL con dependientes en vistas
**Estado:** PARCIAL

**Decisión sugerida:** Las 4 vistas siguen operativas y las 9 columnas críticas siguen presentes, pero no existe ningún event trigger DDL activo que impida un DROP COLUMN futuro (sigue siendo solo una convención documentada). Para blindaje técnico real, crear un event trigger ON ddl_command_end / sql_drop que bloquee DROP COLUMN sobre esta lista.

<details><summary>Métricas crudas</summary>

```json
{
  "vistas": {
    "core.vw_actor_territorio": "OK",
    "core.vw_alerta_estado": "OK",
    "analytics.vw_eravisa_survival": "OK",
    "analytics.vw_anexo_14_seguimiento_compromisos": "OK"
  },
  "columnas_criticas_presentes": {
    "core.actores.distrito_id": true,
    "core.alertas_tempranas.aprobada_en": true,
    "core.alertas_tempranas.aprobada_por": true,
    "core.alertas_tempranas.fecha_remision": true,
    "core.alertas_tempranas.fecha_validacion": true,
    "core.alertas_tempranas.validada_por": true,
    "core.casos.fecha_cierre": true,
    "core.compromisos.alcance_id": true,
    "core.compromisos.documento_origen_id": true
  },
  "event_triggers_detectados": []
}
```
</details>

## ⚠️ Ítem 8 — Catálogo cat_estados_caso (id=2 ausente)
**Estado:** PENDIENTE

**Decisión sugerida:** id=2 sigue sin existir. Es una decisión de negocio abierta: documentarlo formalmente como 'hueco intencional' o insertar 'Latente/Suspendido' según el plan original.

<details><summary>Métricas crudas</summary>

```json
{
  "catalogo_actual": [
    {
      "id": 1,
      "codigo": "Abierto",
      "es_activo": true
    },
    {
      "id": 3,
      "codigo": "Resuelto",
      "es_activo": false
    },
    {
      "id": 4,
      "codigo": "Archivado",
      "es_activo": false
    }
  ]
}
```
</details>

## ⚠️ Ítem 9 — Desambiguación AT-2026-48/49 y variantes -bis
**Estado:** PENDIENTE

**Decisión sugerida:** Pendiente(s): AT-2026-48-bis sigue sin caso_id; AT-2026-48-bis sigue con 0 actores vinculados; AT-2026-49-bis sigue con 0 actores vinculados. Decidir manualmente a qué caso de core.casos asociar AT-2026-48-bis (Escalamiento DPA Morro Sama, Tacna) y qué actores vincular en core.alertas_actores.

<details><summary>Métricas crudas</summary>

```json
{
  "estado_actual": [
    {
      "codigo_alerta": "AT-2026-48",
      "caso_id": "7c81ab23-62f4-4799-9cd1-9d3cabe2ef0d",
      "region_id": 15,
      "provincia_id": 37,
      "distrito_id": 424,
      "anulado_en": null,
      "n_actores": 3
    },
    {
      "codigo_alerta": "AT-2026-48-bis",
      "caso_id": null,
      "region_id": 23,
      "provincia_id": 49,
      "distrito_id": 545,
      "anulado_en": null,
      "n_actores": 0
    },
    {
      "codigo_alerta": "AT-2026-49",
      "caso_id": "86040c3a-e81e-46ba-a564-f5d7e351c78c",
      "region_id": 15,
      "provincia_id": 37,
      "distrito_id": 425,
      "anulado_en": null,
      "n_actores": 3
    },
    {
      "codigo_alerta": "AT-2026-49-bis",
      "caso_id": "25c62486-8629-4763-81d5-94d3e49851c8",
      "region_id": 20,
      "provincia_id": 57,
      "distrito_id": 618,
      "anulado_en": null,
      "n_actores": 0
    }
  ],
  "pendientes": [
    "AT-2026-48-bis sigue sin caso_id",
    "AT-2026-48-bis sigue con 0 actores vinculados",
    "AT-2026-49-bis sigue con 0 actores vinculados"
  ]
}
```
</details>

## 🧭 Ítem 10 — Vínculos puente diferidos de Fase 5.2 (proxies en BD)
**Estado:** REQUIERE_DECISION_HUMANA

**Decisión sugerida:** ACT-003 sigue ausente de core.actores: las filas que lo referenciaban requieren decisión humana (dar de alta el actor desde el acta origen o descartar esas relaciones). Hay 21 caso(s) con código histórico CS-PA-* (21 sin actores vinculados) pendientes de mapeo a su caso desagregado vigente. Persisten 72 demanda(s) sin caso_id ni alerta_id.

<details><summary>Métricas crudas</summary>

```json
{
  "ACT-003_existe_en_db": false,
  "casos_codigo_CS-PA-*": 21,
  "de_esos_con_al_menos_un_actor_vinculado": 0,
  "demandas_totalmente_huerfanas_sin_caso_ni_alerta": 72,
  "demandas_con_codigo_padre_legado_pero_sin_caso_id": 72,
  "demandas_sin_caso_id_y_sin_codigo_padre_legado": 100,
  "compromisos_activos_sin_demanda_id": 43
}
```
</details>

## ⚠️ Ítem 11 — CHECK constraints polimórficos *_entidad_tipo
**Estado:** PENDIENTE

**Decisión sugerida:** chk_adjunto_entidad_tipo NO incluye ('caso','compromiso','reunion') todavía (definición actual: CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = ANY ((ARRAY['alerta'::character varying, 'documento'::character varying])::text[]))))). El módulo de seguimiento no podrá adjuntar actas/evidencias a compromisos o reuniones hasta ampliar este CHECK.

<details><summary>Métricas crudas</summary>

```json
{
  "definiciones_actuales": {
    "chk_adjunto_entidad_tipo": "CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = ANY ((ARRAY['alerta'::character varying, 'documento'::character varying])::text[]))))",
    "chk_envios_comunicacion_entidad_tipo": "CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = 'caso'::text)))",
    "chk_medios_entidad_tipo": "CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = ANY ((ARRAY['actor'::character varying, 'local'::character varying, 'organizacion'::character varying])::text[]))))",
    "chk_notificaciones_entidad_tipo": "CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = ANY ((ARRAY['actor'::character varying, 'alerta'::character varying, 'caso'::character varying, 'documento'::character varying, 'local'::character varying, 'organizacion'::character varying])::text[]))))",
    "chk_tablero_tarjeta_entidad_tipo": "CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = ANY ((ARRAY['actor'::character varying, 'alerta'::character varying, 'caso'::character varying, 'documento'::character varying, 'local'::character varying, 'organizacion'::character varying])::text[]))))"
  },
  "no_encontrados": []
}
```
</details>

## ⚠️ Ítem 12 — Activación de FKs pendientes (anulacion_id + NOT VALID)
**Estado:** PENDIENTE

**Decisión sugerida:** 0/11 FKs de anulacion_id están activas (total FKs en core/territorio: 335). Faltan activar las FKs marcadas como COLUMNA_EXISTE_SIN_FK: requiere crear primero core.anulaciones (Ítem 22) y luego ejecutar ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY (anulacion_id) REFERENCES core.anulaciones(id). Además hay 0 FK(s) en core/territorio marcadas NOT VALID pendientes de VALIDATE CONSTRAINT.

<details><summary>Métricas crudas</summary>

```json
{
  "total_fk_core_territorio": 335,
  "fk_no_validadas": [],
  "fk_anulacion_id_por_tabla": {
    "casos": "COLUMNA_EXISTE_SIN_FK",
    "alertas_tempranas": "COLUMNA_EXISTE_SIN_FK",
    "compromisos": "COLUMNA_EXISTE_SIN_FK",
    "hitos_compromiso": "COLUMNA_EXISTE_SIN_FK",
    "demandas": "COLUMNA_EXISTE_SIN_FK",
    "documentos": "COLUMNA_EXISTE_SIN_FK",
    "normativas": "COLUMNA_EXISTE_SIN_FK",
    "otros_documentos": "COLUMNA_EXISTE_SIN_FK",
    "medios": "COLUMNA_EXISTE_SIN_FK",
    "caso_cronologia": "COLUMNA_EXISTE_SIN_FK",
    "caso_nudo_critico": "COLUMNA_EXISTE_SIN_FK"
  },
  "columnas_sin_precedente_presentes": {
    "integraciones.entidad_origen_id": true,
    "cambio_normativo.fila_id": true,
    "output_contracts.query_id": true
  }
}
```
</details>

## ⛔ Ítem 13 — riesgos_json/acciones_sugeridas_json (conteo fáctico, sin clasificar)
**Estado:** BLOQUEADO_FALTA_INSUMO

**Decisión sugerida:** Siguen sin JSON completo: ['AT-2026-38', 'AT-2026-91', 'AT-2026-92', 'AT-2026-93']. De ellas, ['AT-2026-91', 'AT-2026-92', 'AT-2026-93'] NO tienen texto narrativo fuente (situacion_actual): hace falta traer el documento/reporte IAES original a la BD antes de ejecutar extracción.

<details><summary>Métricas crudas</summary>

```json
{
  "detalle": [
    {
      "codigo_alerta": "AT-2026-38",
      "tiene_riesgos": true,
      "tiene_acciones": false,
      "tiene_texto_narrativo": true
    },
    {
      "codigo_alerta": "AT-2026-49-bis",
      "tiene_riesgos": true,
      "tiene_acciones": true,
      "tiene_texto_narrativo": true
    },
    {
      "codigo_alerta": "AT-2026-91",
      "tiene_riesgos": false,
      "tiene_acciones": false,
      "tiene_texto_narrativo": false
    },
    {
      "codigo_alerta": "AT-2026-92",
      "tiene_riesgos": false,
      "tiene_acciones": false,
      "tiene_texto_narrativo": false
    },
    {
      "codigo_alerta": "AT-2026-93",
      "tiene_riesgos": false,
      "tiene_acciones": false,
      "tiene_texto_narrativo": false
    },
    {
      "codigo_alerta": "AT-2026-95",
      "tiene_riesgos": true,
      "tiene_acciones": true,
      "tiene_texto_narrativo": true
    },
    {
      "codigo_alerta": "AT-2026-96",
      "tiene_riesgos": true,
      "tiene_acciones": true,
      "tiene_texto_narrativo": true
    }
  ],
  "no_encontradas": [],
  "aun_incompletas": [
    "AT-2026-38",
    "AT-2026-91",
    "AT-2026-92",
    "AT-2026-93"
  ],
  "sin_texto_fuente": [
    "AT-2026-91",
    "AT-2026-92",
    "AT-2026-93"
  ]
}
```
</details>

## ⚠️ Ítem 15 — Homónimos '1 activo + N inactivos' (parte determinista, SIN LLM)
**Estado:** PENDIENTE

**Decisión sugerida:** Todavía hay 50 grupo(s) con el patrón simple '1 registro activo + N inactivos con el mismo nombre' sin fusionar en la BD real (probablemente la ejecución previa corrió en DRY_RUN=True). Esta parte es 100% determinista y se puede ejecutar directamente.

<details><summary>Métricas crudas</summary>

```json
{
  "columna_excluir_fusion_automatica_existe": false,
  "registros_excluidos_manualmente": 0,
  "grupos_patron_simple_pendientes": 50,
  "detalle_patron_simple": [
    {
      "nombre_norm": "absalon asencio acuna",
      "activo_uid": "ba41e265-09b2-4c1a-92d6-68ee23524682",
      "inactivos_uids": [
        "d7791fc5-03bc-4230-a101-9b516fecd3ad"
      ]
    },
    {
      "nombre_norm": "rafael pastor paredes solis",
      "activo_uid": "ffa50b4d-19bb-4e9b-9ecd-73efc4e8490a",
      "inactivos_uids": [
        "11d3976c-fced-4aeb-8c0e-9524e5fb3dd1"
      ]
    },
    {
      "nombre_norm": "freddy orlando galan fiestas",
      "activo_uid": "63cdcd35-ec7c-4838-a460-d2d7f0c10fde",
      "inactivos_uids": [
        "ba01f332-a350-4464-a16e-04467e718f51"
      ]
    },
    {
      "nombre_norm": "jose remigio collazos fiestas",
      "activo_uid": "0034ed04-37bf-47ff-814e-a19ab0d1343a",
      "inactivos_uids": [
        "7d4b3486-aa9d-46fd-b7e8-e098b5e6b9b3"
      ]
    },
    {
      "nombre_norm": "juan salcedo fiestas",
      "activo_uid": "8cf9e640-06a2-4719-82cf-e7899f29c156",
      "inactivos_uids": [
        "7ebe7b44-265b-4cbd-ba80-f8e9f8e4f533"
      ]
    },
    {
      "nombre_norm": "javier querevalu puscas",
      "activo_uid": "0259fc50-2354-4225-b2a4-31a2ff1f4db0",
      "inactivos_uids": [
        "14270485-d3e8-4e96-b7fb-9aa0d2d955fa"
      ]
    },
    {
      "nombre_norm": "cooperativa pesquera de armadores de altura parachique",
      "activo_uid": "9ea25b8c-0b3f-4325-a0d8-b235687afc58",
      "inactivos_uids": [
        "c26faa1c-a556-4fa2-ad3d-4b177ba99bf3"
      ]
    },
    {
      "nombre_norm": "patricia lacey morales franco",
      "activo_uid": "010997c6-2843-4570-aadf-50874d60cbb1",
      "inactivos_uids": [
        "0c7bf0e1-60ac-4be5-a4f1-e1933d6c2ccb"
      ]
    },
    {
      "nombre_norm": "harry jhon hawkins mederos",
      "activo_uid": "35f9d7dc-68af-4a95-a187-93b536845364",
      "inactivos_uids": [
        "7da311d2-fd6a-472c-bd84-08a76e4d7fb2"
      ]
    },
    {
      "nombre_norm": "carlos moulet cedillo",
      "activo_uid": "73481c25-0e6c-4c9f-a14e-e69090240902",
      "inactivos_uids": [
        "373275b0-0ddf-4a3d-aeb3-9e93b1dd78f8"
      ]
    },
    {
      "nombre_norm": "lourdes del pilar alvarez chavez",
      "activo_uid": "236f4860-78ac-42a4-98d6-ee78eabd541e",
      "inactivos_uids": [
        "a2b7235e-4d27-4450-a1e1-af8874b5aa53"
      ]
    },
    {
      "nombre_norm": "harriet jasmine gomez moncada",
      "activo_uid": "5f18a39f-e00a-4715-bdb6-458bdddd3e81",
      "inactivos_uids": [
        "742ac1b0-069c-47d0-9c1e-06cf1915201b"
      ]
    },
    {
      "nombre_norm": "renzo jose figueroa palomino",
      "activo_uid": "7f71d8b8-f6fd-48e7-8651-d1f0b6526d25",
      "inactivos_uids": [
        "da2d9116-bab3-41b8-8666-b6bdcbfffc25"
      ]
    },
    {
      "nombre_norm": "monica patricia saavedra chumbe",
      "activo_uid": "5ba16dbf-5c75-4813-9e27-4f11e72cc47c",
      "inactivos_uids": [
        "ac991691-5b76-4fbe-b970-48a8322c9799"
      ]
    },
    {
      "nombre_norm": "renato guevara carrasco",
      "activo_uid": "7ce20ed8-5dc3-438a-b56c-aef0f896d368",
      "inactivos_uids": [
        "02e605b0-2df9-4fb8-b42b-d6a84cb17362"
      ]
    },
    {
      "nombre_norm": "jose ernesto montalva de falla",
      "activo_uid": "1e5d8239-430c-4a6a-bcf5-55e6e0718965",
      "inactivos_uids": [
        "5bedc339-63c2-4a47-b90b-c5fcd77a6459"
      ]
    },
    {
      "nombre_norm": "cesar jose bernabe perez",
      "activo_uid": "4cb8e943-0bf1-472c-b034-acd5b8c9c1d1",
      "inactivos_uids": [
        "f52b1ee3-20e3-4267-9ead-17a5cd1659b1"
      ]
    },
    {
      "nombre_norm": "sergio rodriguez soria",
      "activo_uid": "d9e27297-438a-407b-8700-3269d1c86b2f",
      "inactivos_uids": [
        "edcb640b-8731-4af5-905c-e025622db4b9"
      ]
    },
    {
      "nombre_norm": "marybel vidal matos",
      "activo_uid": "656ba756-eea4-448d-adaf-6070a2471f5b",
      
```
</details>

## ❓ Ítem 19/20 — Hitos sin fecha_real / compromisos-hitos sin responsable
**Estado:** NO_VERIFICABLE

**Decisión sugerida:** Una o más consultas de hitos/compromisos fallaron; revisar las métricas.

<details><summary>Métricas crudas</summary>

```json
{
  "hitos_cumplido_sin_fecha_real": "NO_VERIFICABLE: UndefinedColumn: column \"fecha_real\" does not exist\nLINE 1: ...ROM core.hitos_compromiso WHERE estado_id = 3 AND fecha_real...\n                                                             ^\n",
  "hito_especial_CS-2025-0002_C001_H001": [
    {
      "id": "9acd5352-7c00-453d-8fc3-400358b4bbd9",
      "compromiso_id": "8b41ada3-c103-43a7-a64f-734accb24fa6",
      "codigo_hito": "CS-2025-0002_C001_H001",
      "descripcion_hito": "Gestión y obtención de financiamiento para la ejecución del proyecto.\n(Solicitud de demanda de recursos adicionales al MEF y aprobación para la inclusión del proyecto en el APM 2027-2028)",
      "estado_id": 1,
      "origen_dato": "MANUAL",
      "nivel_clasificacion": 2,
      "anulado_en": null,
      "anulado_por": null,
      "anulacion_id": null,
      "motivo_anulacion": null,
      "responsable_usuario_id": null,
      "responsable_texto": null,
      "unidad_responsable_id": 1,
      "updated_at": "2026-12-07 20:16:11.239532+00:00",
      "updated_by": null
    }
  ],
  "compromisos_sin_punto_focal": 53,
  "hitos_sin_responsable": 118,
  "compromisos_activos_total": 53,
  "compromisos_con_unidad_responsable_generica_id1": 53
}
```
</details>

## ⚠️ Ítem 21 — Completitud de las 21 mesas de diálogo y enlaces documentales
**Estado:** PENDIENTE

**Decisión sugerida:** De 21 mesas, vacíos operativos por campo: {'link_evidencia': 19, 'fecha_instalacion': 18, 'prorrogas_modificatorias': 12, 'doc_designacion': 11, 'fecha_fin_vigencia': 8, 'fecha_norma': 6, 'sectorista_usuario_id': 5}. casos.link_reporte_pdf NULL: 92/92, casos.link_analisis_caso NULL: 92/92, compromisos.evidencia_cumplimiento_uri NULL: 56/56. Requiere trabajo humano de enlace documental (Drive/SGD) y completitud de fechas.

<details><summary>Métricas crudas</summary>

```json
{
  "total_mesas": 21,
  "nulos_por_campo": {
    "link_evidencia": 19,
    "fecha_instalacion": 18,
    "prorrogas_modificatorias": 12,
    "doc_designacion": 11,
    "fecha_fin_vigencia": 8,
    "fecha_norma": 6,
    "sectorista_usuario_id": 5
  },
  "total_casos": 92,
  "casos_link_reporte_pdf_null": 92,
  "casos_link_analisis_caso_null": 92,
  "total_compromisos": 56,
  "compromisos_evidencia_cumplimiento_uri_null": 56
}
```
</details>

## 🧭 Ítem 22 — core.anulaciones + saneamiento de huérfanos en caso anulado
**Estado:** REQUIERE_DECISION_HUMANA

**Decisión sugerida:** core.anulaciones existe (0 filas), pero aún no está enlazada sistemáticamente por FKs (ver Ítem 12). SIGUEN activos sobre casos anulados: 0 alerta(s), 1 demanda(s), 0 compromiso(s). Decidir caso por caso si se anulan en cascada o se reasignan a un caso vigente.

<details><summary>Métricas crudas</summary>

```json
{
  "tabla_existe": true,
  "columnas": [
    {
      "column_name": "id",
      "data_type": "uuid",
      "is_nullable": "NO"
    },
    {
      "column_name": "entidad_tipo",
      "data_type": "character varying",
      "is_nullable": "NO"
    },
    {
      "column_name": "entidad_id",
      "data_type": "uuid",
      "is_nullable": "NO"
    },
    {
      "column_name": "motivo",
      "data_type": "text",
      "is_nullable": "NO"
    },
    {
      "column_name": "norma_o_sustento",
      "data_type": "text",
      "is_nullable": "YES"
    },
    {
      "column_name": "anulado_por",
      "data_type": "uuid",
      "is_nullable": "YES"
    },
    {
      "column_name": "anulado_en",
      "data_type": "timestamp with time zone",
      "is_nullable": "NO"
    },
    {
      "column_name": "estado",
      "data_type": "character varying",
      "is_nullable": "NO"
    }
  ],
  "filas_actuales": 0,
  "alertas_activas_en_caso_anulado": 0,
  "demandas_activas_en_caso_anulado": 1,
  "compromisos_activos_en_caso_anulado": 0
}
```
</details>

## ⚠️ Ítem 23 — Triggers de integridad en cascada para anulaciones
**Estado:** PENDIENTE

**Decisión sugerida:** No se encontró ningún trigger de cascada para anulaciones en el esquema core (44 triggers activos en total, ninguno coincide). Hoy un caso puede anularse dejando hijos activos sin bloqueo.

<details><summary>Métricas crudas</summary>

```json
{
  "triggers_core_totales": 44,
  "triggers_relacionados_anulacion": []
}
```
</details>

## ⚠️ Ítem 24/25 — Cifrado PII de actores + purga de columnas planas heredadas
**Estado:** PENDIENTE

**Decisión sugerida:** core.actores: 163 email(s) y 3 teléfono(s) siguen en texto plano. core.actor_datos_personales (existe=True): columnas planas con datos = {'dni': 0, 'email': 0, 'telefono_alt': 0, 'telefono_raw': 21, 'telefono_contacto': 13}; columnas cifradas con datos = {'dni_cifrado': 597, 'dni_hmac': 597, 'email_cifrado': 117, 'telefono_cifrado': 562}. Vista segura v_actor_datos_personales_seguro = True. El worker de cifrado PII (Ítem 24) y la purga de columnas heredadas (Ítem 25) siguen pendientes. Antes de purgar columnas planas, confirmar que ningún servicio o vista las lea directamente.

<details><summary>Métricas crudas</summary>

```json
{
  "core_actores_email_contacto_no_null": 163,
  "core_actores_telefono_contacto_no_null": 3,
  "actor_datos_personales_existe": true,
  "columnas_planas_con_datos": {
    "dni": 0,
    "email": 0,
    "telefono_alt": 0,
    "telefono_raw": 21,
    "telefono_contacto": 13
  },
  "columnas_cifradas_con_datos": {
    "dni_cifrado": 597,
    "dni_hmac": 597,
    "email_cifrado": 117,
    "telefono_cifrado": 562
  },
  "vista_segura_existe": true
}
```
</details>

## ⚠️ Ítem 26 — Consolidación de audit.* y congelamiento de legacy.log_accesos
**Estado:** PENDIENTE

**Decisión sugerida:** Tablas de auditoría presentes: {'audit.cambios': True, 'audit.datos_personales_acceso': True, 'audit.descargas': True, 'core.log_accesos': True, 'legacy.log_accesos': True}. legacy.log_accesos todavía tiene permisos de escritura activos para: [{'grantee': 'neondb_owner', 'privilege_type': 'DELETE'}, {'grantee': 'neondb_owner', 'privilege_type': 'INSERT'}, {'grantee': 'neondb_owner', 'privilege_type': 'UPDATE'}]; falta ejecutar REVOKE INSERT, UPDATE, DELETE para dejarla como histórico de solo lectura.

<details><summary>Métricas crudas</summary>

```json
{
  "tablas_existentes": {
    "audit.cambios": true,
    "audit.datos_personales_acceso": true,
    "audit.descargas": true,
    "core.log_accesos": true,
    "legacy.log_accesos": true
  },
  "permisos_escritura_legacy_log_accesos": [
    {
      "grantee": "neondb_owner",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "neondb_owner",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "neondb_owner",
      "privilege_type": "UPDATE"
    }
  ]
}
```
</details>
