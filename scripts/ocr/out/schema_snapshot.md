# Snapshot de Esquema Real — `avisa`
- **Generado:** `2026-12-10T18:30:02.093008+00:00`
- **Tablas:** 253 | **Vistas:** 26

## 1. Índice de Tablas y Conteo de Filas
| Tabla | Filas | Columnas | FKs | CHECKs | Triggers |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `audit.cambios` | 174 | 9 | 0 | 1 | 0 |
| `audit.datos_personales_acceso` | 5058 | 8 | 0 | 1 | 3 |
| `audit.descargas` | 17 | 11 | 0 | 0 | 0 |
| `core.actor_alias` | 272 | 8 | 1 | 2 | 0 |
| `core.actor_datos_personales` | 803 | 17 | 3 | 1 | 2 |
| `core.actor_fusion` | 134 | 6 | 3 | 1 | 0 |
| `core.actor_membresia` | 311 | 6 | 2 | 1 | 1 |
| `core.actores` | 1643 | 32 | 12 | 7 | 3 |
| `core.acuerdo_ospa_sni` | 0 | 15 | 5 | 6 | 0 |
| `core.adjunto` | 4 | 14 | 2 | 2 | 0 |
| `core.alerta_destinatario` | 0 | 11 | 4 | 3 | 1 |
| `core.alerta_especies` | 18 | 2 | 2 | 0 | 0 |
| `core.alerta_hechos` | 401 | 8 | 2 | 0 | 0 |
| `core.alerta_revision` | 1 | 5 | 2 | 0 | 0 |
| `core.alerta_triaje` | 0 | 12 | 6 | 3 | 1 |
| `core.alertas_actores` | 211 | 2 | 2 | 0 | 0 |
| `core.alertas_tempranas` | 91 | 51 | 18 | 6 | 3 |
| `core.anulaciones` | 0 | 8 | 0 | 0 | 0 |
| `core.banco_datos_tratamiento` | 1 | 18 | 2 | 4 | 0 |
| `core.cambio_normativo` | 0 | 14 | 3 | 2 | 0 |
| `core.capacidad_campo` | 0 | 3 | 1 | 2 | 0 |
| `core.capacitacion_participantes` | 9 | 4 | 2 | 0 | 0 |
| `core.capacitaciones` | 1 | 16 | 3 | 1 | 0 |
| `core.caso_cronologia` | 90 | 24 | 8 | 2 | 1 |
| `core.caso_distritos` | 23 | 2 | 2 | 0 | 0 |
| `core.caso_duplicado_descartado` | 5 | 6 | 3 | 1 | 0 |
| `core.caso_estado_historial` | 129 | 11 | 6 | 1 | 0 |
| `core.caso_factores` | 0 | 4 | 2 | 0 | 0 |
| `core.caso_lugares` | 0 | 2 | 2 | 0 | 0 |
| `core.caso_nudo_critico` | 0 | 23 | 8 | 2 | 1 |
| `core.caso_regiones` | 129 | 3 | 2 | 0 | 0 |
| `core.casos` | 92 | 49 | 19 | 5 | 5 |
| `core.casos_actores` | 287 | 12 | 4 | 3 | 1 |
| `core.cat_alcances_alerta` | 3 | 2 | 0 | 0 | 0 |
| `core.cat_alcances_geograficos` | 5 | 2 | 0 | 0 | 0 |
| `core.cat_ciclos_intervencion` | 5 | 3 | 0 | 0 | 0 |
| `core.cat_clasificacion` | 3 | 2 | 0 | 0 | 0 |
| `core.cat_especies` | 39 | 8 | 0 | 0 | 0 |
| `core.cat_estados_caso` | 3 | 3 | 0 | 0 | 0 |
| `core.cat_estados_compromiso` | 4 | 4 | 0 | 1 | 0 |
| `core.cat_estados_hito` | 4 | 3 | 0 | 0 | 0 |
| `core.cat_estados_integracion` | 8 | 3 | 0 | 0 | 0 |
| `core.cat_estados_sugerencia` | 5 | 6 | 0 | 1 | 0 |
| `core.cat_factores_contexto` | 5 | 3 | 0 | 0 | 0 |
| `core.cat_mapeo_estado_externo` | 3 | 4 | 0 | 0 | 0 |
| `core.cat_naturalezas_caso` | 2 | 3 | 0 | 0 | 0 |
| `core.cat_nivel_identificacion` | 5 | 3 | 0 | 0 | 0 |
| `core.cat_niveles_alerta` | 4 | 6 | 0 | 1 | 0 |
| `core.cat_niveles_conflicto` | 4 | 4 | 0 | 0 | 1 |
| `core.cat_niveles_riesgo` | 3 | 3 | 0 | 0 | 0 |
| `core.cat_perfiles_actor` | 3 | 3 | 0 | 0 | 0 |
| `core.cat_pip_etapas` | 12 | 4 | 1 | 0 | 0 |
| `core.cat_pip_fases` | 6 | 3 | 0 | 0 | 0 |
| `core.cat_prioridades_alerta` | 4 | 4 | 0 | 1 | 0 |
| `core.cat_prioridades_atencion` | 3 | 3 | 0 | 0 | 0 |
| `core.cat_privilegio` | 1 | 5 | 0 | 0 | 0 |
| `core.cat_roles_actor` | 4 | 3 | 0 | 0 | 0 |
| `core.cat_roles_funcionales` | 4 | 4 | 0 | 0 | 0 |
| `core.cat_subsectores` | 3 | 4 | 0 | 0 | 0 |
| `core.cat_tematicas` | 6 | 6 | 0 | 0 | 0 |
| `core.cat_tipos_actor` | 3 | 3 | 0 | 0 | 0 |
| `core.cat_tipos_cambio_caso` | 6 | 4 | 0 | 0 | 0 |
| `core.cat_tipos_capacitacion` | 4 | 2 | 0 | 0 | 0 |
| `core.cat_tipos_documento` | 17 | 5 | 0 | 0 | 0 |
| `core.cat_tipos_espacio_dialogo` | 7 | 2 | 0 | 0 | 0 |
| `core.cat_tipos_fuente_integracion` | 21 | 3 | 0 | 0 | 0 |
| `core.cat_tipos_hecho` | 7 | 2 | 0 | 0 | 0 |
| `core.cat_tipos_organizacion` | 7 | 3 | 0 | 0 | 0 |
| `core.cat_tipos_reunion` | 4 | 2 | 0 | 0 | 0 |
| `core.cat_tipos_sugerencia` | 8 | 4 | 0 | 0 | 0 |
| `core.cat_unidades_organicas` | 86 | 8 | 2 | 0 | 0 |
| `core.compromiso_colaboradores` | 0 | 2 | 2 | 0 | 0 |
| `core.compromiso_demandas` | 18 | 5 | 2 | 0 | 0 |
| `core.compromiso_distritos` | 0 | 2 | 2 | 0 | 0 |
| `core.compromiso_evento` | 0 | 6 | 2 | 0 | 0 |
| `core.compromiso_pip` | 0 | 11 | 2 | 0 | 0 |
| `core.compromisos` | 56 | 35 | 14 | 7 | 2 |
| `core.configuracion` | 0 | 5 | 1 | 0 | 0 |
| `core.consulta_reniec` | 0 | 10 | 5 | 2 | 4 |
| `core.cronologia_vinculos` | 0 | 3 | 3 | 1 | 0 |
| `core.demandas` | 229 | 30 | 8 | 3 | 2 |
| `core.demandas_actores` | 141 | 3 | 2 | 1 | 1 |
| `core.demandas_evidencias` | 0 | 6 | 1 | 1 | 0 |
| `core.derivaciones_alerta` | 0 | 7 | 2 | 1 | 1 |
| `core.distritos` | 1891 | 4 | 1 | 1 | 0 |
| `core.documento_actores` | 70 | 4 | 2 | 0 | 0 |
| `core.documento_extraccion` | 0 | 11 | 2 | 2 | 0 |
| `core.documento_lista_blanca` | 9 | 4 | 0 | 0 | 0 |
| `core.documento_version` | 0 | 12 | 2 | 0 | 0 |
| `core.documentos` | 171 | 34 | 10 | 3 | 1 |
| `core.entidades` | 71 | 6 | 0 | 0 | 0 |
| `core.envios_comunicacion` | 17 | 17 | 1 | 3 | 0 |
| `core.feature_flags` | 9 | 6 | 1 | 0 | 0 |
| `core.flujo_definicion` | 12 | 10 | 0 | 3 | 1 |
| `core.flujo_estado` | 5 | 7 | 0 | 1 | 0 |
| `core.fuentes_evidencia` | 0 | 5 | 1 | 2 | 0 |
| `core.hitos_compromiso` | 118 | 16 | 7 | 1 | 2 |
| `core.hitos_compromiso_estado_historico` | 0 | 7 | 3 | 0 | 1 |
| `core.integraciones` | 20 | 13 | 1 | 3 | 0 |
| `core.local_responsables` | 0 | 6 | 1 | 0 | 0 |
| `core.locales` | 31 | 17 | 1 | 0 | 0 |
| `core.log_accesos` | 857 | 9 | 2 | 1 | 0 |
| `core.mapa_matriz_excel` | 34 | 8 | 1 | 1 | 0 |
| `core.medios` | 142 | 31 | 4 | 7 | 0 |
| `core.mesa_ficha` | 21 | 25 | 7 | 3 | 1 |
| `core.mesa_miembros` | 62 | 8 | 2 | 2 | 0 |
| `core.mesas_dialogo` | 21 | 26 | 4 | 2 | 2 |
| `core.migracion_conflicto` | 498 | 11 | 1 | 1 | 0 |
| `core.migracion_log` | 55 | 2 | 0 | 0 | 0 |
| `core.normativas` | 0 | 19 | 4 | 3 | 1 |
| `core.notificaciones` | 0 | 9 | 1 | 2 | 0 |
| `core.organizaciones` | 340 | 22 | 4 | 2 | 0 |
| `core.otros_documentos` | 0 | 18 | 4 | 1 | 1 |
| `core.outbox_integracion` | 0 | 12 | 3 | 0 | 1 |
| `core.output_contracts` | 0 | 12 | 6 | 1 | 0 |
| `core.permiso_aprobacion` | 0 | 6 | 2 | 1 | 0 |
| `core.plan_acciones` | 0 | 9 | 2 | 2 | 0 |
| `core.planes_accion` | 0 | 4 | 1 | 1 | 0 |
| `core.privilegio_usuario` | 1 | 9 | 3 | 2 | 0 |
| `core.proceso_instancia` | 157 | 21 | 8 | 4 | 1 |
| `core.provincias` | 196 | 4 | 1 | 1 | 0 |
| `core.query_cache` | 0 | 6 | 1 | 0 | 0 |
| `core.regiones` | 25 | 4 | 1 | 1 | 0 |
| `core.reunion_participantes` | 15 | 5 | 3 | 0 | 0 |
| `core.reuniones_dialogo` | 36 | 28 | 8 | 2 | 1 |
| `core.riesgo_social_ordinal` | 0 | 10 | 2 | 3 | 0 |
| `core.roles` | 10 | 6 | 1 | 1 | 0 |
| `core.secuencia_codigo` | 23 | 3 | 0 | 1 | 0 |
| `core.sugerencia` | 0 | 34 | 14 | 4 | 1 |
| `core.suscripcion_notificacion` | 4 | 8 | 1 | 0 | 0 |
| `core.tablero_tarjeta` | 0 | 15 | 3 | 3 | 0 |
| `core.tablero_tarjeta_evento` | 0 | 7 | 2 | 0 | 0 |
| `core.usuario_preferencia` | 2 | 4 | 1 | 0 | 0 |
| `core.usuario_roles` | 49 | 4 | 2 | 0 | 0 |
| `core.usuario_territorio` | 35 | 2 | 2 | 0 | 0 |
| `core.usuarios` | 34 | 13 | 1 | 0 | 0 |
| `kag.actor_name_history` | 1643 | 7 | 1 | 1 | 2 |
| `kag.actor_profile` | 0 | 4 | 1 | 0 | 0 |
| `kag.actor_profile_attribute` | 0 | 14 | 3 | 4 | 0 |
| `kag.anomalia_contextual` | 0 | 7 | 1 | 2 | 0 |
| `kag.arista_evidencia` | 0 | 4 | 2 | 0 | 0 |
| `kag.aristas` | 765 | 17 | 7 | 4 | 0 |
| `kag.atributo_evidencia` | 0 | 4 | 2 | 0 | 0 |
| `kag.cat_clases_arista` | 6 | 2 | 0 | 0 | 0 |
| `kag.cat_corpus` | 6 | 3 | 0 | 0 | 0 |
| `kag.cat_tipos_arista` | 20 | 6 | 1 | 0 | 0 |
| `kag.cat_tipos_nodo` | 15 | 2 | 0 | 0 | 0 |
| `kag.comunidad` | 0 | 6 | 3 | 0 | 1 |
| `kag.comunidad_corrida` | 0 | 10 | 1 | 0 | 0 |
| `kag.comunidad_miembro` | 0 | 3 | 3 | 0 | 1 |
| `kag.comunidad_resumen` | 0 | 6 | 2 | 0 | 1 |
| `kag.contraste` | 0 | 20 | 6 | 6 | 0 |
| `kag.documento_fragmento` | 0 | 9 | 2 | 1 | 0 |
| `kag.documento_fuente` | 10 | 10 | 3 | 0 | 0 |
| `kag.embedding` | 0 | 8 | 3 | 1 | 0 |
| `kag.entity_merge_log` | 0 | 7 | 2 | 1 | 0 |
| `kag.entity_merge_members` | 0 | 3 | 2 | 1 | 0 |
| `kag.hipotesis` | 0 | 9 | 3 | 3 | 0 |
| `kag.hipotesis_en_salida` | 0 | 3 | 2 | 1 | 1 |
| `kag.hipotesis_evidencia` | 0 | 3 | 2 | 1 | 0 |
| `kag.metrica_nodo` | 0 | 5 | 1 | 0 | 0 |
| `kag.nodos` | 2202 | 6 | 1 | 0 | 1 |
| `kag.objetivo` | 0 | 6 | 1 | 0 | 0 |
| `kag.saturacion` | 0 | 7 | 2 | 1 | 0 |
| `kag.vacio_informacion` | 0 | 7 | 2 | 1 | 0 |
| `kag.validacion_hallazgo` | 0 | 7 | 2 | 1 | 0 |
| `legacy._hojas` | 86 | 5 | 0 | 0 | 0 |
| `legacy.bridge_actor_grupo` | 0 | 4 | 0 | 0 | 0 |
| `legacy.bridge_alerta_actor` | 162 | 7 | 0 | 0 | 0 |
| `legacy.bridge_alerta_actorestado` | 5 | 4 | 0 | 0 | 0 |
| `legacy.bridge_alerta_demandas` | 231 | 6 | 0 | 0 | 0 |
| `legacy.bridge_alerta_recurso` | 32 | 4 | 0 | 0 | 0 |
| `legacy.bridge_capacitacion_participant` | 9 | 6 | 0 | 0 | 0 |
| `legacy.bridge_caso_actor` | 80 | 4 | 0 | 0 | 0 |
| `legacy.bridge_caso_actor_estado` | 61 | 4 | 0 | 0 | 0 |
| `legacy.bridge_caso_actorestado` | 1 | 4 | 0 | 0 | 0 |
| `legacy.bridge_caso_causas` | 4 | 5 | 0 | 0 | 0 |
| `legacy.bridge_caso_demandas` | 12 | 6 | 0 | 0 | 0 |
| `legacy.bridge_caso_depto` | 87 | 7 | 0 | 0 | 0 |
| `legacy.bridge_caso_descencadenantes` | 1 | 5 | 0 | 0 | 0 |
| `legacy.bridge_caso_impulsores` | 5 | 5 | 0 | 0 | 0 |
| `legacy.bridge_caso_ineteres_comunes` | 0 | 5 | 0 | 0 | 0 |
| `legacy.bridge_caso_intereses` | 0 | 6 | 0 | 0 | 0 |
| `legacy.bridge_caso_medios` | 4 | 8 | 0 | 0 | 0 |
| `legacy.bridge_caso_necesidades` | 0 | 6 | 0 | 0 | 0 |
| `legacy.bridge_caso_posiciones` | 0 | 6 | 0 | 0 | 0 |
| `legacy.bridge_caso_recurso` | 0 | 4 | 0 | 0 | 0 |
| `legacy.bridge_clima_actor` | 1 | 6 | 0 | 0 | 0 |
| `legacy.bridge_clima_actor_estado` | 1 | 6 | 0 | 0 | 0 |
| `legacy.bridge_nodo_actor` | 3 | 5 | 0 | 0 | 0 |
| `legacy.bridge_radar_actor` | 1 | 5 | 0 | 0 | 0 |
| `legacy.bridge_reporte_actor` | 1 | 6 | 0 | 0 | 0 |
| `legacy.bridge_reporte_actor_estado` | 1 | 6 | 0 | 0 | 0 |
| `legacy.bridge_sectorista_departamento` | 27 | 4 | 0 | 0 | 0 |
| `legacy.dim_acciones_hitos` | 8 | 14 | 0 | 0 | 0 |
| `legacy.dim_actores` | 828 | 17 | 0 | 0 | 0 |
| `legacy.dim_actores_estado` | 108 | 17 | 0 | 0 | 0 |
| `legacy.dim_alertas` | 83 | 32 | 0 | 0 | 0 |
| `legacy.dim_anuncios_acuerdos` | 0 | 8 | 0 | 0 | 0 |
| `legacy.dim_area_responsable` | 66 | 6 | 0 | 0 | 0 |
| `legacy.dim_autoridades` | 2 | 13 | 0 | 0 | 0 |
| `legacy.dim_capacitaciones` | 1 | 21 | 0 | 0 | 0 |
| `legacy.dim_causas` | 0 | 3 | 0 | 0 | 0 |
| `legacy.dim_climasocial` | 7 | 29 | 0 | 0 | 0 |
| `legacy.dim_climasocial_focalizado` | 6 | 27 | 0 | 0 | 0 |
| `legacy.dim_coordinacion_tecnica` | 4 | 14 | 0 | 0 | 0 |
| `legacy.dim_demandas` | 325 | 10 | 0 | 0 | 0 |
| `legacy.dim_departamentos` | 27 | 12 | 0 | 0 | 0 |
| `legacy.dim_descencadenantes` | 0 | 3 | 0 | 0 | 0 |
| `legacy.dim_destinatarios_fijos` | 4 | 8 | 0 | 0 | 0 |
| `legacy.dim_distritos` | 698 | 12 | 0 | 0 | 0 |
| `legacy.dim_entidad_responsable` | 23 | 6 | 0 | 0 | 0 |
| `legacy.dim_estado_proceso` | 5 | 5 | 0 | 0 | 0 |
| `legacy.dim_hitos` | 12 | 14 | 0 | 0 | 0 |
| `legacy.dim_impulsores` | 0 | 3 | 0 | 0 | 0 |
| `legacy.dim_intervencion` | 4 | 3 | 0 | 0 | 0 |
| `legacy.dim_locales` | 27 | 16 | 0 | 0 | 0 |
| `legacy.dim_medios` | 0 | 6 | 0 | 0 | 0 |
| `legacy.dim_mesas_grupos` | 21 | 24 | 0 | 0 | 0 |
| `legacy.dim_nivel_alertas` | 4 | 5 | 0 | 0 | 0 |
| `legacy.dim_organizacion` | 224 | 17 | 0 | 0 | 0 |
| `legacy.dim_paso_proceso` | 3 | 6 | 0 | 0 | 0 |
| `legacy.dim_paso_proceso_caso` | 4 | 7 | 0 | 0 | 0 |
| `legacy.dim_perfil` | 3 | 3 | 0 | 0 | 0 |
| `legacy.dim_provincias` | 70 | 9 | 0 | 0 | 0 |
| `legacy.dim_punto_focal` | 17 | 13 | 0 | 0 | 0 |
| `legacy.dim_recurso_pesca` | 37 | 7 | 0 | 0 | 0 |
| `legacy.dim_redaccion` | 51 | 14 | 0 | 0 | 0 |
| `legacy.dim_reporte_rapido` | 1 | 26 | 0 | 0 | 0 |
| `legacy.dim_responsable` | 3 | 5 | 0 | 0 | 0 |
| `legacy.dim_riesgos` | 3 | 3 | 0 | 0 | 0 |
| `legacy.dim_rol_actor` | 4 | 4 | 0 | 0 | 0 |
| `legacy.dim_sectoristas` | 15 | 14 | 0 | 0 | 0 |
| `legacy.dim_tipo_actor` | 3 | 3 | 0 | 0 | 0 |
| `legacy.dim_tipo_actor_radar` | 3 | 3 | 0 | 0 | 0 |
| `legacy.dim_tipo_cambio` | 6 | 4 | 0 | 0 | 0 |
| `legacy.dim_tipo_caso` | 4 | 4 | 0 | 0 | 0 |
| `legacy.dim_tipo_org` | 4 | 3 | 0 | 0 | 0 |
| `legacy.dim_tipo_proceso` | 4 | 7 | 0 | 0 | 0 |
| `legacy.dim_tipo_sector` | 3 | 4 | 0 | 0 | 0 |
| `legacy.dim_tipo_tematica` | 7 | 4 | 0 | 0 | 0 |
| `legacy.dim_unidades_organicas_responsa` | 27 | 7 | 0 | 0 | 0 |
| `legacy.fact_analisis_casos` | 1 | 27 | 0 | 0 | 0 |
| `legacy.fact_casos` | 35 | 30 | 0 | 0 | 0 |
| `legacy.fact_hechos_casos` | 80 | 14 | 0 | 0 | 0 |
| `legacy.fact_historial_estado` | 27 | 11 | 0 | 0 | 0 |
| `legacy.fact_nodo` | 1 | 10 | 0 | 0 | 0 |
| `legacy.fact_proceso_caso` | 36 | 11 | 0 | 0 | 0 |
| `legacy.fact_proceso_reporte` | 99 | 9 | 0 | 0 | 0 |
| `legacy.fact_red_radar` | 1 | 7 | 0 | 0 | 0 |
| `legacy.log_accesos` | 857 | 6 | 0 | 0 | 0 |
| `legacy.log_envios` | 17 | 14 | 0 | 0 | 0 |
| `legacy.respuestas_de_formulario_1` | 1 | 24 | 0 | 0 | 0 |

## 2. Columnas Polimórficas (`*entidad_tipo*` / `*_tipo`)
- `core.adjunto.entidad_tipo` (`character varying`)
- `core.alertas_tempranas.fuente_tipo` (`character varying`)
- `core.anulaciones.entidad_tipo` (`character varying`)
- `core.demandas_evidencias.fuente_tipo` (`character varying`)
- `core.envios_comunicacion.entidad_tipo` (`character varying`)
- `core.integraciones.entidad_origen_tipo` (`character varying`)
- `core.medios.entidad_tipo` (`character varying`)
- `core.notificaciones.entidad_tipo` (`character varying`)
- `core.sugerencia.entidad_tipo` (`character varying`)
- `core.tablero_tarjeta.entidad_tipo` (`character varying`)
- `kag.cat_tipos_arista.origen_tipo` (`character varying`)
- `kag.cat_tipos_arista.destino_tipo` (`character varying`)

## 3. Detalle Completo por Tabla
### `audit.cambios` (174 filas)
- **Columnas:** `id` (uuid NOT NULL), `tabla` (text NOT NULL), `registro_id` (text NOT NULL), `accion` (text NOT NULL), `usuario_id` (uuid), `rol_codigo` (text), `datos_antes` (jsonb), `datos_despues` (jsonb), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `cambios_accion_check` (CHECK): `CHECK ((accion = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text])))`
  - `cambios_accion_not_null` (n): `NOT NULL accion`
  - `cambios_created_at_not_null` (n): `NOT NULL created_at`
  - `cambios_id_not_null` (n): `NOT NULL id`
  - `cambios_registro_id_not_null` (n): `NOT NULL registro_id`
  - `cambios_tabla_not_null` (n): `NOT NULL tabla`
  - `cambios_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `audit.datos_personales_acceso` (5058 filas)
- **Columnas:** `id` (bigint NOT NULL), `ocurrido_en` (timestamp with time zone NOT NULL), `usuario` (text NOT NULL), `operacion` (text NOT NULL), `actor_uid` (uuid), `motivo` (text), `filas_afectadas` (integer NOT NULL), `contexto` (jsonb NOT NULL)
- **Constraints:**
  - `datos_personales_acceso_operacion_check` (CHECK): `CHECK ((operacion = ANY (ARRAY['select_descifrado'::text, 'select_reniec'::text, 'insert'::text, 'update'::text, 'delete'::text, 'export'::text])))`
  - `datos_personales_acceso_contexto_not_null` (n): `NOT NULL contexto`
  - `datos_personales_acceso_filas_afectadas_not_null` (n): `NOT NULL filas_afectadas`
  - `datos_personales_acceso_id_not_null` (n): `NOT NULL id`
  - `datos_personales_acceso_ocurrido_en_not_null` (n): `NOT NULL ocurrido_en`
  - `datos_personales_acceso_operacion_not_null` (n): `NOT NULL operacion`
  - `datos_personales_acceso_usuario_not_null` (n): `NOT NULL usuario`
  - `datos_personales_acceso_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
- **Triggers:**
  - `tg_append_only_row`: `CREATE TRIGGER tg_append_only_row BEFORE DELETE OR UPDATE ON audit.datos_personales_acceso FOR EACH ROW EXECUTE FUNCTION audit.tg_rechazar_mutacion()`
  - `tg_append_only_stmt`: `CREATE TRIGGER tg_append_only_stmt BEFORE DELETE OR UPDATE ON audit.datos_personales_acceso FOR EACH STATEMENT EXECUTE FUNCTION audit.tg_rechazar_mutacion()`
  - `tg_append_only_truncate`: `CREATE TRIGGER tg_append_only_truncate BEFORE TRUNCATE ON audit.datos_personales_acceso FOR EACH STATEMENT EXECUTE FUNCTION audit.tg_rechazar_mutacion()`

### `audit.descargas` (17 filas)
- **Columnas:** `id` (uuid NOT NULL), `ocurrido_en` (timestamp with time zone NOT NULL), `usuario_id` (uuid), `usuario_nombre` (text), `usuario_rol` (text), `entidad` (text NOT NULL), `formato` (text), `filtros` (jsonb), `filas` (integer), `ip` (text), `user_agent` (text)
- **Constraints:**
  - `descargas_entidad_not_null` (n): `NOT NULL entidad`
  - `descargas_id_not_null` (n): `NOT NULL id`
  - `descargas_ocurrido_en_not_null` (n): `NOT NULL ocurrido_en`
  - `descargas_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.actor_alias` (272 filas)
- **Columnas:** `id` (uuid NOT NULL), `actor_uid` (uuid NOT NULL), `alias` (character varying NOT NULL), `tipo` (character varying NOT NULL), `fuente` (character varying), `confianza` (numeric), `es_validado_humano` (boolean NOT NULL), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `actor_alias_confianza_check` (CHECK): `CHECK (((confianza IS NULL) OR ((confianza >= (0)::numeric) AND (confianza <= (1)::numeric))))`
  - `actor_alias_tipo_check` (CHECK): `CHECK (((tipo)::text = ANY (ARRAY[('ALIAS'::character varying)::text, ('ABREVIATURA'::character varying)::text, ('CARGO'::character varying)::text, ('NOMBRE_HISTORICO'::character varying)::text, ('SOBRENOMBRE'::character varying)::text])))`
  - `actor_alias_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid) ON DELETE CASCADE`
  - `actor_alias_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `actor_alias_alias_not_null` (n): `NOT NULL alias`
  - `actor_alias_created_at_not_null` (n): `NOT NULL created_at`
  - `actor_alias_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `actor_alias_id_not_null` (n): `NOT NULL id`
  - `actor_alias_tipo_not_null` (n): `NOT NULL tipo`
  - `actor_alias_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `actor_alias_unico` (UNIQUE): `UNIQUE (actor_uid, alias)`

### `core.actor_datos_personales` (803 filas)
- **Columnas:** `actor_uid` (uuid NOT NULL), `telefono_contacto` (character varying), `genero` (character varying), `autoidentificacion_etnica` (character varying), `base_legal` (character varying), `fecha_consentimiento` (date), `nivel_clasificacion` (smallint NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `dni` (character varying), `email` (character varying), `telefono_alt` (character varying), `telefono_raw` (character varying), `dni_cifrado` (bytea), `email_cifrado` (bytea), `telefono_cifrado` (bytea), `dni_hmac` (bytea), `base_legal_id` (smallint)
- **Constraints:**
  - `actor_datos_personales_genero_check` (CHECK): `CHECK (((genero)::text = ANY (ARRAY[('Femenino'::character varying)::text, ('Masculino'::character varying)::text, ('No_binario'::character varying)::text, ('No_declara'::character varying)::text])))`
  - `actor_datos_personales_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid) ON DELETE CASCADE`
  - `actor_datos_personales_base_legal_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (base_legal_id) REFERENCES ref.base_legal_tratamiento(id)`
  - `actor_datos_personales_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `actor_datos_personales_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `actor_datos_personales_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `actor_datos_personales_updated_at_not_null` (n): `NOT NULL updated_at`
  - `actor_datos_personales_pkey` (PRIMARY_KEY): `PRIMARY KEY (actor_uid)`
- **Triggers:**
  - `tg_audit_datos_personales`: `CREATE TRIGGER tg_audit_datos_personales AFTER INSERT OR DELETE OR UPDATE ON core.actor_datos_personales FOR EACH ROW EXECUTE FUNCTION core.tg_audit_datos_personales()`
  - `trg_pii_solo_identificados`: `CREATE TRIGGER trg_pii_solo_identificados BEFORE INSERT OR UPDATE ON core.actor_datos_personales FOR EACH ROW EXECUTE FUNCTION core.tg_pii_solo_identificados()`

### `core.actor_fusion` (134 filas)
- **Columnas:** `id` (uuid NOT NULL), `actor_origen_id` (uuid NOT NULL), `actor_destino_id` (uuid NOT NULL), `detalle` (jsonb), `fusionado_por` (uuid), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `actor_fusion_check` (CHECK): `CHECK ((actor_origen_id <> actor_destino_id))`
  - `actor_fusion_actor_destino_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_destino_id) REFERENCES core.actores(actor_uid)`
  - `actor_fusion_actor_origen_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_origen_id) REFERENCES core.actores(actor_uid)`
  - `fk_actor_fusion_fusionado_por` (FOREIGN_KEY): `FOREIGN KEY (fusionado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `actor_fusion_actor_destino_id_not_null` (n): `NOT NULL actor_destino_id`
  - `actor_fusion_actor_origen_id_not_null` (n): `NOT NULL actor_origen_id`
  - `actor_fusion_created_at_not_null` (n): `NOT NULL created_at`
  - `actor_fusion_id_not_null` (n): `NOT NULL id`
  - `actor_fusion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.actor_membresia` (311 filas)
- **Columnas:** `id` (uuid NOT NULL), `persona_uid` (uuid NOT NULL), `organizacion_uid` (uuid NOT NULL), `cargo` (character varying), `valid_from` (date), `valid_to` (date)
- **Constraints:**
  - `actor_membresia_check` (CHECK): `CHECK ((persona_uid <> organizacion_uid))`
  - `actor_membresia_organizacion_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (organizacion_uid) REFERENCES core.actores(actor_uid)`
  - `actor_membresia_persona_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (persona_uid) REFERENCES core.actores(actor_uid)`
  - `actor_membresia_id_not_null` (n): `NOT NULL id`
  - `actor_membresia_organizacion_uid_not_null` (n): `NOT NULL organizacion_uid`
  - `actor_membresia_persona_uid_not_null` (n): `NOT NULL persona_uid`
  - `actor_membresia_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
- **Triggers:**
  - `trg_membresia_nace`: `CREATE TRIGGER trg_membresia_nace AFTER INSERT ON core.actor_membresia FOR EACH ROW EXECUTE FUNCTION kag.membresia_nace()`

### `core.actores` (1643 filas)
- **Columnas:** `actor_uid` (uuid NOT NULL), `nombre_actual` (character varying NOT NULL), `fecha_ultimo_cambio_nombre` (date), `naturaleza` (character varying NOT NULL), `tipo_actor_id` (integer NOT NULL), `rol_actor_id` (integer NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid), `origen_dato` (character varying NOT NULL), `confidence` (numeric), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `email_contacto` (character varying), `cargo_actual` (text), `nivel_gobierno` (character varying), `categoria` (character varying), `perfil_id` (smallint), `rol_funcional_id` (smallint), `distrito_id` (integer), `foto_url` (character varying), `activo` (boolean NOT NULL), `perfil_descripcion` (text), `abreviatura` (character varying), `codigo_legado` (character varying), `nivel_identificacion_id` (smallint NOT NULL), `caso_ancla_id` (uuid), `organizacion_ancla_uid` (uuid), `confianza` (numeric), `region_id` (integer), `telefono_contacto` (character varying)
- **Constraints:**
  - `actores_confianza_check` (CHECK): `CHECK (((confianza IS NULL) OR ((confianza >= (0)::numeric) AND (confianza <= (1)::numeric))))`
  - `actores_confidence_check` (CHECK): `CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))`
  - `actores_naturaleza_check` (CHECK): `CHECK (((naturaleza)::text = ANY (ARRAY[('persona'::character varying)::text, ('organizacion'::character varying)::text])))`
  - `actores_nivel_gobierno_check` (CHECK): `CHECK (((nivel_gobierno)::text = ANY (ARRAY[('Nacional'::character varying)::text, ('Regional'::character varying)::text, ('Local'::character varying)::text, ('Empresa'::character varying)::text, ('Sociedad_Civil'::character varying)::text])))`
  - `actores_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('KAG'::character varying)::text, ('WORKFLOW'::character varying)::text, ('AVISA_HISTORICO'::character varying)::text, ('WHATSAPP'::character varying)::text])))`
  - `ck_actor_anclaje` (CHECK): `CHECK (((nivel_identificacion_id <= 3) OR (caso_ancla_id IS NOT NULL) OR (organizacion_ancla_uid IS NOT NULL)))`
  - `ck_actor_sin_geo_si_no_identificado` (CHECK): `CHECK (((nivel_identificacion_id < 4) OR ((distrito_id IS NULL) AND (region_id IS NULL))))`
  - `actores_caso_ancla_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_ancla_id) REFERENCES core.casos(id) ON DELETE SET NULL`
  - `actores_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `actores_distrito_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (distrito_id) REFERENCES core.distritos(id)`
  - `actores_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `actores_nivel_identificacion_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_identificacion_id) REFERENCES core.cat_nivel_identificacion(id)`
  - `actores_organizacion_ancla_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (organizacion_ancla_uid) REFERENCES core.actores(actor_uid) ON DELETE SET NULL`
  - `actores_perfil_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (perfil_id) REFERENCES core.cat_perfiles_actor(id)`
  - `actores_region_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (region_id) REFERENCES core.regiones(id)`
  - `actores_rol_actor_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (rol_actor_id) REFERENCES core.cat_roles_actor(id)`
  - `actores_rol_funcional_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (rol_funcional_id) REFERENCES core.cat_roles_funcionales(id)`
  - `actores_tipo_actor_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_actor_id) REFERENCES core.cat_tipos_actor(id)`
  - `actores_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `actores_activo_not_null` (n): `NOT NULL activo`
  - `actores_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `actores_created_at_not_null` (n): `NOT NULL created_at`
  - `actores_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `actores_naturaleza_not_null` (n): `NOT NULL naturaleza`
  - `actores_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `actores_nivel_identificacion_id_not_null` (n): `NOT NULL nivel_identificacion_id`
  - `actores_nombre_actual_not_null` (n): `NOT NULL nombre_actual`
  - `actores_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `actores_rol_actor_id_not_null` (n): `NOT NULL rol_actor_id`
  - `actores_tipo_actor_id_not_null` (n): `NOT NULL tipo_actor_id`
  - `actores_updated_at_not_null` (n): `NOT NULL updated_at`
  - `actores_pkey` (PRIMARY_KEY): `PRIMARY KEY (actor_uid)`
  - `actores_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
- **Triggers:**
  - `trg_actor_nace`: `CREATE TRIGGER trg_actor_nace AFTER INSERT ON core.actores FOR EACH ROW EXECUTE FUNCTION kag.actor_nace()`
  - `trg_actor_renombra`: `CREATE TRIGGER trg_actor_renombra AFTER UPDATE OF nombre_actual ON core.actores FOR EACH ROW EXECUTE FUNCTION kag.actor_renombra()`
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.actores FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.acuerdo_ospa_sni` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `ospa_actor_uid` (uuid NOT NULL), `planta_actor_uid` (uuid NOT NULL), `caso_id` (uuid), `fecha_suscripcion` (date NOT NULL), `vigencia_hasta` (date), `volumen_comprometido_tn` (numeric), `volumen_entregado_tn` (numeric), `precio_acordado_sol_kg` (numeric), `precio_efectivo_sol_kg` (numeric), `estado` (character varying NOT NULL), `fuente_documento_id` (uuid), `denominador_conocido` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `notas` (text)
- **Constraints:**
  - `acuerdo_ospa_sni_check` (CHECK): `CHECK (((volumen_entregado_tn IS NULL) OR (volumen_comprometido_tn IS NULL) OR (volumen_entregado_tn <= volumen_comprometido_tn)))`
  - `acuerdo_ospa_sni_estado_check` (CHECK): `CHECK (((estado)::text = ANY (ARRAY[('vigente'::character varying)::text, ('vencido'::character varying)::text, ('incumplido'::character varying)::text, ('suspendido'::character varying)::text])))`
  - `acuerdo_ospa_sni_precio_acordado_sol_kg_check` (CHECK): `CHECK (((precio_acordado_sol_kg IS NULL) OR (precio_acordado_sol_kg >= (0)::numeric)))`
  - `acuerdo_ospa_sni_precio_efectivo_sol_kg_check` (CHECK): `CHECK (((precio_efectivo_sol_kg IS NULL) OR (precio_efectivo_sol_kg >= (0)::numeric)))`
  - `acuerdo_ospa_sni_volumen_comprometido_tn_check` (CHECK): `CHECK (((volumen_comprometido_tn IS NULL) OR (volumen_comprometido_tn >= (0)::numeric)))`
  - `acuerdo_ospa_sni_volumen_entregado_tn_check` (CHECK): `CHECK (((volumen_entregado_tn IS NULL) OR (volumen_entregado_tn >= (0)::numeric)))`
  - `acuerdo_ospa_sni_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `acuerdo_ospa_sni_fuente_documento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (fuente_documento_id) REFERENCES kag.documento_fuente(id)`
  - `acuerdo_ospa_sni_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `acuerdo_ospa_sni_ospa_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (ospa_actor_uid) REFERENCES core.actores(actor_uid)`
  - `acuerdo_ospa_sni_planta_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (planta_actor_uid) REFERENCES core.actores(actor_uid)`
  - `acuerdo_ospa_sni_denominador_conocido_not_null` (n): `NOT NULL denominador_conocido`
  - `acuerdo_ospa_sni_estado_not_null` (n): `NOT NULL estado`
  - `acuerdo_ospa_sni_fecha_suscripcion_not_null` (n): `NOT NULL fecha_suscripcion`
  - `acuerdo_ospa_sni_id_not_null` (n): `NOT NULL id`
  - `acuerdo_ospa_sni_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `acuerdo_ospa_sni_ospa_actor_uid_not_null` (n): `NOT NULL ospa_actor_uid`
  - `acuerdo_ospa_sni_planta_actor_uid_not_null` (n): `NOT NULL planta_actor_uid`
  - `acuerdo_ospa_sni_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.adjunto` (4 filas)
- **Columnas:** `id` (uuid NOT NULL), `entidad_tipo` (character varying NOT NULL), `entidad_id` (uuid NOT NULL), `nombre` (character varying NOT NULL), `mime` (character varying), `tamano_bytes` (bigint), `contenido` (bytea), `hash_sha256` (character), `descripcion` (text), `subido_por` (uuid), `created_at` (timestamp with time zone NOT NULL), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `motivo_anulacion` (text)
- **Constraints:**
  - `adjunto_entidad_tipo_check` (CHECK): `CHECK (((entidad_tipo)::text = ANY ((ARRAY['alerta'::character varying, 'compromiso'::character varying, 'hito'::character varying, 'documento'::character varying, 'reunion'::character varying, 'caso'::character varying, 'demanda'::character varying])::text[])))`
  - `chk_adjunto_entidad_tipo` (CHECK): `CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = ANY ((ARRAY['alerta'::character varying, 'documento'::character varying])::text[]))))`
  - `fk_adjunto_anulado_por` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `fk_adjunto_subido_por` (FOREIGN_KEY): `FOREIGN KEY (subido_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `adjunto_created_at_not_null` (n): `NOT NULL created_at`
  - `adjunto_entidad_id_not_null` (n): `NOT NULL entidad_id`
  - `adjunto_entidad_tipo_not_null` (n): `NOT NULL entidad_tipo`
  - `adjunto_id_not_null` (n): `NOT NULL id`
  - `adjunto_nombre_not_null` (n): `NOT NULL nombre`
  - `adjunto_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.alerta_destinatario` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `alerta_id` (uuid NOT NULL), `usuario_id` (uuid), `cargo` (character varying), `canal` (character varying NOT NULL), `motivo` (character varying), `notificado_en` (timestamp with time zone), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid)
- **Constraints:**
  - `alerta_destinatario_canal_valido` (CHECK): `CHECK (((canal)::text = ANY (ARRAY[('correo'::character varying)::text, ('whatsapp'::character varying)::text, ('sms'::character varying)::text])))`
  - `alerta_destinatario_identidad` (CHECK): `CHECK (((usuario_id IS NULL) <> (cargo IS NULL)))`
  - `alerta_destinatario_notificado_coherente` (CHECK): `CHECK (((notificado_en IS NULL) OR (notificado_en >= created_at)))`
  - `alerta_destinatario_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alerta_id) REFERENCES core.alertas_tempranas(id) ON DELETE CASCADE`
  - `alerta_destinatario_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `alerta_destinatario_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `alerta_destinatario_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id) ON DELETE RESTRICT`
  - `alerta_destinatario_alerta_id_not_null` (n): `NOT NULL alerta_id`
  - `alerta_destinatario_canal_not_null` (n): `NOT NULL canal`
  - `alerta_destinatario_created_at_not_null` (n): `NOT NULL created_at`
  - `alerta_destinatario_id_not_null` (n): `NOT NULL id`
  - `alerta_destinatario_updated_at_not_null` (n): `NOT NULL updated_at`
  - `alerta_destinatario_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.alerta_destinatario FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.alerta_especies` (18 filas)
- **Columnas:** `alerta_id` (uuid NOT NULL), `especie_id` (smallint NOT NULL)
- **Constraints:**
  - `alerta_especies_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alerta_id) REFERENCES core.alertas_tempranas(id) ON DELETE CASCADE`
  - `alerta_especies_especie_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (especie_id) REFERENCES core.cat_especies(id)`
  - `alerta_especies_alerta_id_not_null` (n): `NOT NULL alerta_id`
  - `alerta_especies_especie_id_not_null` (n): `NOT NULL especie_id`
  - `alerta_especies_pkey` (PRIMARY_KEY): `PRIMARY KEY (alerta_id, especie_id)`

### `core.alerta_hechos` (401 filas)
- **Columnas:** `id` (uuid NOT NULL), `alerta_id` (uuid NOT NULL), `fecha` (date), `descripcion` (text NOT NULL), `orden` (integer NOT NULL), `created_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `anulado_en` (timestamp with time zone)
- **Constraints:**
  - `alerta_hechos_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alerta_id) REFERENCES core.alertas_tempranas(id) ON DELETE CASCADE`
  - `fk_alerta_hechos_created_by` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `alerta_hechos_alerta_id_not_null` (n): `NOT NULL alerta_id`
  - `alerta_hechos_created_at_not_null` (n): `NOT NULL created_at`
  - `alerta_hechos_descripcion_not_null` (n): `NOT NULL descripcion`
  - `alerta_hechos_id_not_null` (n): `NOT NULL id`
  - `alerta_hechos_orden_not_null` (n): `NOT NULL orden`
  - `alerta_hechos_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.alerta_revision` (1 filas)
- **Columnas:** `id` (uuid NOT NULL), `alerta_id` (uuid NOT NULL), `usuario_id` (uuid), `accion` (character varying), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `alerta_revision_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alerta_id) REFERENCES core.alertas_tempranas(id) ON DELETE CASCADE`
  - `fk_alerta_revision_usuario_id` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `alerta_revision_alerta_id_not_null` (n): `NOT NULL alerta_id`
  - `alerta_revision_created_at_not_null` (n): `NOT NULL created_at`
  - `alerta_revision_id_not_null` (n): `NOT NULL id`
  - `alerta_revision_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.alerta_triaje` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `alerta_id` (uuid NOT NULL), `estado` (character varying NOT NULL), `motivo` (text), `duplicada_de` (uuid), `nivel_clasificacion` (smallint NOT NULL), `triado_por` (uuid), `triado_en` (timestamp with time zone NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid)
- **Constraints:**
  - `alerta_triaje_estado_check` (CHECK): `CHECK (((estado)::text = ANY ((ARRAY['pendiente'::character varying, 'en_triage'::character varying, 'confirmada'::character varying, 'descartada'::character varying, 'duplicada'::character varying])::text[])))`
  - `alerta_triaje_motivo_obligatorio` (CHECK): `CHECK ((((estado)::text <> ALL ((ARRAY['descartada'::character varying, 'duplicada'::character varying])::text[])) OR ((motivo IS NOT NULL) AND (btrim(motivo) <> ''::text))))`
  - `alerta_triaje_no_autoduplicada` (CHECK): `CHECK (((duplicada_de IS NULL) OR (duplicada_de <> alerta_id)))`
  - `alerta_triaje_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alerta_id) REFERENCES core.alertas_tempranas(id) ON DELETE CASCADE`
  - `alerta_triaje_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `alerta_triaje_duplicada_de_fkey` (FOREIGN_KEY): `FOREIGN KEY (duplicada_de) REFERENCES core.alertas_tempranas(id) ON DELETE SET NULL`
  - `alerta_triaje_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `alerta_triaje_triado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (triado_por) REFERENCES core.usuarios(id)`
  - `alerta_triaje_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `alerta_triaje_alerta_id_not_null` (n): `NOT NULL alerta_id`
  - `alerta_triaje_created_at_not_null` (n): `NOT NULL created_at`
  - `alerta_triaje_estado_not_null` (n): `NOT NULL estado`
  - `alerta_triaje_id_not_null` (n): `NOT NULL id`
  - `alerta_triaje_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `alerta_triaje_triado_en_not_null` (n): `NOT NULL triado_en`
  - `alerta_triaje_updated_at_not_null` (n): `NOT NULL updated_at`
  - `alerta_triaje_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `alerta_triaje_alerta_id_key` (UNIQUE): `UNIQUE (alerta_id)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.alerta_triaje FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.alertas_actores` (211 filas)
- **Columnas:** `alerta_id` (uuid NOT NULL), `actor_id` (uuid NOT NULL)
- **Constraints:**
  - `alertas_actores_actor_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_id) REFERENCES core.actores(actor_uid)`
  - `alertas_actores_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alerta_id) REFERENCES core.alertas_tempranas(id) ON DELETE CASCADE`
  - `alertas_actores_actor_id_not_null` (n): `NOT NULL actor_id`
  - `alertas_actores_alerta_id_not_null` (n): `NOT NULL alerta_id`
  - `alertas_actores_pkey` (PRIMARY_KEY): `PRIMARY KEY (alerta_id, actor_id)`

### `core.alertas_tempranas` (91 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo_alerta` (character varying NOT NULL), `caso_id` (uuid), `prioridad_id` (smallint), `fecha_reporte` (date NOT NULL), `situacion_actual` (text), `riesgos_json` (jsonb), `acciones_sugeridas_json` (jsonb), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid), `origen_dato` (character varying NOT NULL), `confidence` (numeric), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `titulo` (character varying), `nivel_alerta_id` (smallint), `descripcion_riesgo` (text), `hechos_recientes` (text), `acciones_oaipcs` (text), `paso_actual` (smallint), `fecha_validacion` (date), `fecha_remision` (date), `estado_legado` (character varying), `fuente_tipo` (character varying), `fuente_descripcion` (text), `fuente_url` (character varying), `distrito_id` (integer), `sectorista_usuario_id` (uuid), `mesa_id` (uuid), `codigo_legado` (character varying), `subsector_id` (integer), `aprobada_por` (uuid), `aprobada_en` (timestamp with time zone), `visibilidad` (character varying NOT NULL), `validada_por` (uuid), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `anulacion_id` (uuid), `motivo_anulacion` (text), `archivado_en` (timestamp with time zone), `archivado_por` (uuid), `motivo_archivo` (text), `nivel_riesgo_id` (smallint), `alcance_id` (smallint), `region_id` (integer), `provincia_id` (integer), `actores_clave` (jsonb), `demandas_inmediatas` (jsonb), `plantilla_whatsapp` (text)
- **Constraints:**
  - `alertas_aprobacion_coherente` (CHECK): `CHECK (((aprobada_en IS NULL) OR (aprobada_por IS NOT NULL)))`
  - `alertas_cuatro_ojos` (CHECK): `CHECK (((validada_por IS NULL) OR (aprobada_por IS NULL) OR (validada_por <> aprobada_por)))`
  - `alertas_tempranas_confidence_check` (CHECK): `CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))`
  - `alertas_tempranas_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('KAG'::character varying)::text, ('WORKFLOW'::character varying)::text, ('AVISA_HISTORICO'::character varying)::text, ('WHATSAPP'::character varying)::text])))`
  - `alertas_validacion_coherente` (CHECK): `CHECK (((validada_por IS NULL) = (fecha_validacion IS NULL)))`
  - `alertas_visibilidad_valida` (CHECK): `CHECK (((visibilidad)::text = ANY (ARRAY[('interna'::character varying)::text, ('ejecutiva'::character varying)::text, ('sectorial'::character varying)::text])))`
  - `alertas_tempranas_alcance_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alcance_id) REFERENCES core.cat_alcances_alerta(id)`
  - `alertas_tempranas_anulado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `alertas_tempranas_aprobada_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (aprobada_por) REFERENCES core.usuarios(id) ON DELETE RESTRICT`
  - `alertas_tempranas_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `alertas_tempranas_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `alertas_tempranas_distrito_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (distrito_id) REFERENCES core.distritos(id)`
  - `alertas_tempranas_mesa_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (mesa_id) REFERENCES core.mesas_dialogo(id)`
  - `alertas_tempranas_nivel_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_alerta_id) REFERENCES core.cat_niveles_alerta(id)`
  - `alertas_tempranas_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `alertas_tempranas_nivel_riesgo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_riesgo_id) REFERENCES core.cat_niveles_riesgo(id)`
  - `alertas_tempranas_prioridad_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (prioridad_id) REFERENCES core.cat_prioridades_alerta(id)`
  - `alertas_tempranas_provincia_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (provincia_id) REFERENCES core.provincias(id)`
  - `alertas_tempranas_region_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (region_id) REFERENCES core.regiones(id)`
  - `alertas_tempranas_sectorista_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (sectorista_usuario_id) REFERENCES core.usuarios(id)`
  - `alertas_tempranas_subsector_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (subsector_id) REFERENCES core.cat_subsectores(id)`
  - `alertas_tempranas_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `alertas_tempranas_validada_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (validada_por) REFERENCES core.usuarios(id) ON DELETE RESTRICT`
  - `fk_alertas_tempranas_archivado_por` (FOREIGN_KEY): `FOREIGN KEY (archivado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `alertas_tempranas_codigo_alerta_not_null` (n): `NOT NULL codigo_alerta`
  - `alertas_tempranas_created_at_not_null` (n): `NOT NULL created_at`
  - `alertas_tempranas_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `alertas_tempranas_fecha_reporte_not_null` (n): `NOT NULL fecha_reporte`
  - `alertas_tempranas_id_not_null` (n): `NOT NULL id`
  - `alertas_tempranas_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `alertas_tempranas_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `alertas_tempranas_updated_at_not_null` (n): `NOT NULL updated_at`
  - `alertas_tempranas_visibilidad_not_null` (n): `NOT NULL visibilidad`
  - `alertas_tempranas_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `alertas_tempranas_codigo_alerta_key` (UNIQUE): `UNIQUE (codigo_alerta)`
  - `alertas_tempranas_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
- **Triggers:**
  - `alertas_g21_visibilidad`: `CREATE TRIGGER alertas_g21_visibilidad BEFORE INSERT OR UPDATE ON core.alertas_tempranas FOR EACH ROW EXECUTE FUNCTION core.tg_alerta_g21_visibilidad()`
  - `trg_alerta_nace`: `CREATE TRIGGER trg_alerta_nace AFTER INSERT ON core.alertas_tempranas FOR EACH ROW EXECUTE FUNCTION core.tg_alerta_nace()`
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.alertas_tempranas FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.anulaciones` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `entidad_tipo` (character varying NOT NULL), `entidad_id` (uuid NOT NULL), `motivo` (text NOT NULL), `norma_o_sustento` (text), `anulado_por` (uuid), `anulado_en` (timestamp with time zone NOT NULL), `estado` (character varying NOT NULL)
- **Constraints:**
  - `anulaciones_anulado_en_not_null` (n): `NOT NULL anulado_en`
  - `anulaciones_entidad_id_not_null` (n): `NOT NULL entidad_id`
  - `anulaciones_entidad_tipo_not_null` (n): `NOT NULL entidad_tipo`
  - `anulaciones_estado_not_null` (n): `NOT NULL estado`
  - `anulaciones_id_not_null` (n): `NOT NULL id`
  - `anulaciones_motivo_not_null` (n): `NOT NULL motivo`
  - `anulaciones_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.banco_datos_tratamiento` (1 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL), `finalidad` (text NOT NULL), `categorias_datos` (text NOT NULL), `colectivos_afectados` (text), `tiempo_conservacion_meses` (smallint NOT NULL), `nivel_seguridad` (smallint NOT NULL), `medidas_seguridad` (text), `flujo_transfronterizo` (boolean NOT NULL), `oficial_datos_usuario_id` (uuid), `fecha_inscripcion_anpdp` (date), `codigo_registro_anpdp` (character varying), `estado` (character varying NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `activo` (boolean NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `ck_banco_conservacion` (CHECK): `CHECK ((tiempo_conservacion_meses > 0))`
  - `ck_banco_estado` (CHECK): `CHECK (((estado)::text = ANY (ARRAY[('pendiente'::character varying)::text, ('inscrito'::character varying)::text, ('actualizacion_pendiente'::character varying)::text, ('baja'::character varying)::text])))`
  - `ck_banco_inscripcion` (CHECK): `CHECK ((((estado)::text <> 'inscrito'::text) OR ((fecha_inscripcion_anpdp IS NOT NULL) AND (codigo_registro_anpdp IS NOT NULL))))`
  - `ck_banco_nivel_seguridad` (CHECK): `CHECK (((nivel_seguridad >= 1) AND (nivel_seguridad <= 3)))`
  - `banco_datos_tratamiento_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `banco_datos_tratamiento_oficial_datos_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (oficial_datos_usuario_id) REFERENCES core.usuarios(id)`
  - `banco_datos_tratamiento_activo_not_null` (n): `NOT NULL activo`
  - `banco_datos_tratamiento_categorias_datos_not_null` (n): `NOT NULL categorias_datos`
  - `banco_datos_tratamiento_codigo_not_null` (n): `NOT NULL codigo`
  - `banco_datos_tratamiento_created_at_not_null` (n): `NOT NULL created_at`
  - `banco_datos_tratamiento_estado_not_null` (n): `NOT NULL estado`
  - `banco_datos_tratamiento_finalidad_not_null` (n): `NOT NULL finalidad`
  - `banco_datos_tratamiento_flujo_transfronterizo_not_null` (n): `NOT NULL flujo_transfronterizo`
  - `banco_datos_tratamiento_id_not_null` (n): `NOT NULL id`
  - `banco_datos_tratamiento_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `banco_datos_tratamiento_nivel_seguridad_not_null` (n): `NOT NULL nivel_seguridad`
  - `banco_datos_tratamiento_nombre_not_null` (n): `NOT NULL nombre`
  - `banco_datos_tratamiento_tiempo_conservacion_meses_not_null` (n): `NOT NULL tiempo_conservacion_meses`
  - `banco_datos_tratamiento_updated_at_not_null` (n): `NOT NULL updated_at`
  - `banco_datos_tratamiento_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `banco_datos_tratamiento_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cambio_normativo` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `tabla_objetivo` (character varying NOT NULL), `accion` (character varying NOT NULL), `fila_id` (smallint), `payload_antes` (jsonb), `payload_despues` (jsonb NOT NULL), `norma_referencia` (character varying NOT NULL), `solicitado_por` (uuid NOT NULL), `aprobado_por` (uuid), `aprobado_en` (timestamp with time zone), `aplicado_en` (timestamp with time zone), `revertido_en` (timestamp with time zone), `revertido_por` (uuid), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `cambio_normativo_accion_check` (CHECK): `CHECK (((accion)::text = ANY (ARRAY[('insertar'::character varying)::text, ('modificar'::character varying)::text, ('desactivar'::character varying)::text])))`
  - `cambio_normativo_check` (CHECK): `CHECK (((aplicado_en IS NULL) OR (aprobado_por IS NOT NULL)))`
  - `cambio_normativo_aprobado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (aprobado_por) REFERENCES core.usuarios(id)`
  - `cambio_normativo_revertido_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (revertido_por) REFERENCES core.usuarios(id)`
  - `cambio_normativo_solicitado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (solicitado_por) REFERENCES core.usuarios(id)`
  - `cambio_normativo_accion_not_null` (n): `NOT NULL accion`
  - `cambio_normativo_created_at_not_null` (n): `NOT NULL created_at`
  - `cambio_normativo_id_not_null` (n): `NOT NULL id`
  - `cambio_normativo_norma_referencia_not_null` (n): `NOT NULL norma_referencia`
  - `cambio_normativo_payload_despues_not_null` (n): `NOT NULL payload_despues`
  - `cambio_normativo_solicitado_por_not_null` (n): `NOT NULL solicitado_por`
  - `cambio_normativo_tabla_objetivo_not_null` (n): `NOT NULL tabla_objetivo`
  - `cambio_normativo_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.capacidad_campo` (0 filas)
- **Columnas:** `usuario_id` (uuid NOT NULL), `mes` (date NOT NULL), `horas_disponibles` (numeric NOT NULL)
- **Constraints:**
  - `capacidad_campo_horas_disponibles_check` (CHECK): `CHECK ((horas_disponibles >= (0)::numeric))`
  - `capacidad_campo_mes_check` (CHECK): `CHECK ((mes = (date_trunc('month'::text, (mes)::timestamp with time zone))::date))`
  - `capacidad_campo_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `capacidad_campo_horas_disponibles_not_null` (n): `NOT NULL horas_disponibles`
  - `capacidad_campo_mes_not_null` (n): `NOT NULL mes`
  - `capacidad_campo_usuario_id_not_null` (n): `NOT NULL usuario_id`
  - `capacidad_campo_pkey` (PRIMARY_KEY): `PRIMARY KEY (usuario_id, mes)`

### `core.capacitacion_participantes` (9 filas)
- **Columnas:** `capacitacion_id` (uuid NOT NULL), `actor_uid` (uuid NOT NULL), `inscrito` (boolean NOT NULL), `culmino` (boolean NOT NULL)
- **Constraints:**
  - `capacitacion_participantes_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid)`
  - `capacitacion_participantes_capacitacion_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (capacitacion_id) REFERENCES core.capacitaciones(id) ON DELETE CASCADE`
  - `capacitacion_participantes_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `capacitacion_participantes_capacitacion_id_not_null` (n): `NOT NULL capacitacion_id`
  - `capacitacion_participantes_culmino_not_null` (n): `NOT NULL culmino`
  - `capacitacion_participantes_inscrito_not_null` (n): `NOT NULL inscrito`
  - `capacitacion_participantes_pkey` (PRIMARY_KEY): `PRIMARY KEY (capacitacion_id, actor_uid)`

### `core.capacitaciones` (1 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo` (character varying NOT NULL), `tipo_id` (smallint), `titulo` (character varying NOT NULL), `objetivo` (text), `lugar` (character varying), `distrito_id` (integer), `modalidad` (character varying), `fecha_inicio` (date), `fecha_fin` (date), `duracion` (character varying), `url_documento` (character varying), `estado` (character varying), `created_at` (timestamp with time zone NOT NULL), `origen_dato` (character varying NOT NULL), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `capacitaciones_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('KAG'::character varying)::text, ('WORKFLOW'::character varying)::text, ('AVISA_HISTORICO'::character varying)::text, ('WHATSAPP'::character varying)::text])))`
  - `capacitaciones_distrito_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (distrito_id) REFERENCES core.distritos(id)`
  - `capacitaciones_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `capacitaciones_tipo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_id) REFERENCES core.cat_tipos_capacitacion(id)`
  - `capacitaciones_codigo_not_null` (n): `NOT NULL codigo`
  - `capacitaciones_created_at_not_null` (n): `NOT NULL created_at`
  - `capacitaciones_id_not_null` (n): `NOT NULL id`
  - `capacitaciones_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `capacitaciones_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `capacitaciones_titulo_not_null` (n): `NOT NULL titulo`
  - `capacitaciones_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `capacitaciones_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.caso_cronologia` (90 filas)
- **Columnas:** `id` (uuid NOT NULL), `caso_id` (uuid NOT NULL), `fecha_evento` (date NOT NULL), `descripcion_hecho` (text NOT NULL), `es_hecho_verificable` (boolean NOT NULL), `actor_uid` (uuid), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid), `origen_dato` (character varying NOT NULL), `confidence` (numeric), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `tipo_hecho_id` (smallint), `es_hecho_critico` (boolean NOT NULL), `sectorista_usuario_id` (uuid), `link_evidencia` (character varying), `tipo_evidencia_legado` (character varying), `codigo_legado` (character varying), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `anulacion_id` (uuid), `motivo_anulacion` (text)
- **Constraints:**
  - `caso_cronologia_confidence_check` (CHECK): `CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))`
  - `caso_cronologia_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('KAG'::character varying)::text, ('WORKFLOW'::character varying)::text, ('AVISA_HISTORICO'::character varying)::text, ('WHATSAPP'::character varying)::text])))`
  - `caso_cronologia_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid)`
  - `caso_cronologia_anulado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `caso_cronologia_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `caso_cronologia_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `caso_cronologia_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `caso_cronologia_sectorista_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (sectorista_usuario_id) REFERENCES core.usuarios(id)`
  - `caso_cronologia_tipo_hecho_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_hecho_id) REFERENCES core.cat_tipos_hecho(id)`
  - `caso_cronologia_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `caso_cronologia_caso_id_not_null` (n): `NOT NULL caso_id`
  - `caso_cronologia_created_at_not_null` (n): `NOT NULL created_at`
  - `caso_cronologia_descripcion_hecho_not_null` (n): `NOT NULL descripcion_hecho`
  - `caso_cronologia_es_hecho_critico_not_null` (n): `NOT NULL es_hecho_critico`
  - `caso_cronologia_es_hecho_verificable_not_null` (n): `NOT NULL es_hecho_verificable`
  - `caso_cronologia_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `caso_cronologia_fecha_evento_not_null` (n): `NOT NULL fecha_evento`
  - `caso_cronologia_id_not_null` (n): `NOT NULL id`
  - `caso_cronologia_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `caso_cronologia_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `caso_cronologia_updated_at_not_null` (n): `NOT NULL updated_at`
  - `caso_cronologia_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `caso_cronologia_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.caso_cronologia FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.caso_distritos` (23 filas)
- **Columnas:** `caso_id` (uuid NOT NULL), `distrito_id` (integer NOT NULL)
- **Constraints:**
  - `caso_distritos_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `caso_distritos_distrito_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (distrito_id) REFERENCES core.distritos(id)`
  - `caso_distritos_caso_id_not_null` (n): `NOT NULL caso_id`
  - `caso_distritos_distrito_id_not_null` (n): `NOT NULL distrito_id`
  - `caso_distritos_pkey` (PRIMARY_KEY): `PRIMARY KEY (caso_id, distrito_id)`

### `core.caso_duplicado_descartado` (5 filas)
- **Columnas:** `id` (uuid NOT NULL), `caso_a_id` (uuid NOT NULL), `caso_b_id` (uuid NOT NULL), `motivo` (text), `descartado_por` (uuid), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `caso_duplicado_descartado_check` (CHECK): `CHECK ((caso_a_id <> caso_b_id))`
  - `caso_duplicado_descartado_caso_a_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_a_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `caso_duplicado_descartado_caso_b_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_b_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `fk_caso_duplicado_descartado_descartado_por` (FOREIGN_KEY): `FOREIGN KEY (descartado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `caso_duplicado_descartado_caso_a_id_not_null` (n): `NOT NULL caso_a_id`
  - `caso_duplicado_descartado_caso_b_id_not_null` (n): `NOT NULL caso_b_id`
  - `caso_duplicado_descartado_created_at_not_null` (n): `NOT NULL created_at`
  - `caso_duplicado_descartado_id_not_null` (n): `NOT NULL id`
  - `caso_duplicado_descartado_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `caso_duplicado_descartado_caso_a_id_caso_b_id_key` (UNIQUE): `UNIQUE (caso_a_id, caso_b_id)`

### `core.caso_estado_historial` (129 filas)
- **Columnas:** `id` (uuid NOT NULL), `caso_id` (uuid NOT NULL), `nivel_conflicto_id` (smallint), `nivel_riesgo_id` (smallint NOT NULL), `estado_id` (smallint NOT NULL), `desde` (timestamp with time zone NOT NULL), `hasta` (timestamp with time zone), `motivo` (text), `usuario_id` (uuid), `tipo_cambio_id` (smallint), `codigo_legado` (character varying)
- **Constraints:**
  - `caso_estado_historial_check` (CHECK): `CHECK (((hasta IS NULL) OR (hasta >= desde)))`
  - `caso_estado_historial_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `caso_estado_historial_estado_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (estado_id) REFERENCES core.cat_estados_caso(id)`
  - `caso_estado_historial_nivel_conflicto_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_conflicto_id) REFERENCES core.cat_niveles_conflicto(id)`
  - `caso_estado_historial_nivel_riesgo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_riesgo_id) REFERENCES core.cat_niveles_riesgo(id)`
  - `caso_estado_historial_tipo_cambio_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_cambio_id) REFERENCES core.cat_tipos_cambio_caso(id)`
  - `caso_estado_historial_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `caso_estado_historial_caso_id_not_null` (n): `NOT NULL caso_id`
  - `caso_estado_historial_desde_not_null` (n): `NOT NULL desde`
  - `caso_estado_historial_estado_id_not_null` (n): `NOT NULL estado_id`
  - `caso_estado_historial_id_not_null` (n): `NOT NULL id`
  - `caso_estado_historial_nivel_riesgo_id_not_null` (n): `NOT NULL nivel_riesgo_id`
  - `caso_estado_historial_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `caso_estado_historial_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`

### `core.caso_factores` (0 filas)
- **Columnas:** `caso_id` (uuid NOT NULL), `factor_id` (smallint NOT NULL), `desde` (date NOT NULL), `hasta` (date)
- **Constraints:**
  - `caso_factores_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `caso_factores_factor_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (factor_id) REFERENCES core.cat_factores_contexto(id)`
  - `caso_factores_caso_id_not_null` (n): `NOT NULL caso_id`
  - `caso_factores_desde_not_null` (n): `NOT NULL desde`
  - `caso_factores_factor_id_not_null` (n): `NOT NULL factor_id`
  - `caso_factores_pkey` (PRIMARY_KEY): `PRIMARY KEY (caso_id, factor_id, desde)`

### `core.caso_lugares` (0 filas)
- **Columnas:** `caso_id` (uuid NOT NULL), `lugar_id` (uuid NOT NULL)
- **Constraints:**
  - `caso_lugares_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `caso_lugares_lugar_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (lugar_id) REFERENCES territorio.lugares(id)`
  - `caso_lugares_caso_id_not_null` (n): `NOT NULL caso_id`
  - `caso_lugares_lugar_id_not_null` (n): `NOT NULL lugar_id`
  - `caso_lugares_pkey` (PRIMARY_KEY): `PRIMARY KEY (caso_id, lugar_id)`

### `core.caso_nudo_critico` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `caso_id` (uuid NOT NULL), `compromiso_id` (uuid), `semana_desde` (date NOT NULL), `semana_hasta` (date NOT NULL), `descripcion` (text), `seguimiento` (text), `estado_id` (smallint), `autor_usuario_id` (uuid), `autor_texto` (character varying), `origen_dato` (character varying NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `anulacion_id` (uuid), `motivo_anulacion` (text), `origen_ref` (character varying), `hito_id` (uuid), `validado_por_usuario_id` (uuid), `validado_en` (timestamp with time zone)
- **Constraints:**
  - `chk_caso_nudo_critico_contenido` (CHECK): `CHECK (((descripcion IS NOT NULL) OR (seguimiento IS NOT NULL)))`
  - `chk_caso_nudo_critico_semanas` (CHECK): `CHECK ((semana_hasta >= semana_desde))`
  - `caso_nudo_critico_autor_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (autor_usuario_id) REFERENCES core.usuarios(id)`
  - `caso_nudo_critico_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `caso_nudo_critico_compromiso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (compromiso_id) REFERENCES core.compromisos(id)`
  - `caso_nudo_critico_estado_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (estado_id) REFERENCES core.cat_estados_hito(id)`
  - `caso_nudo_critico_hito_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (hito_id) REFERENCES core.hitos_compromiso(id)`
  - `caso_nudo_critico_validado_por_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (validado_por_usuario_id) REFERENCES core.usuarios(id)`
  - `fk_caso_nudo_critico_anulado_por` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `fk_caso_nudo_critico_created_by` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `caso_nudo_critico_caso_id_not_null` (n): `NOT NULL caso_id`
  - `caso_nudo_critico_created_at_not_null` (n): `NOT NULL created_at`
  - `caso_nudo_critico_id_not_null` (n): `NOT NULL id`
  - `caso_nudo_critico_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `caso_nudo_critico_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `caso_nudo_critico_semana_desde_not_null` (n): `NOT NULL semana_desde`
  - `caso_nudo_critico_semana_hasta_not_null` (n): `NOT NULL semana_hasta`
  - `caso_nudo_critico_updated_at_not_null` (n): `NOT NULL updated_at`
  - `caso_nudo_critico_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
- **Triggers:**
  - `trg_caso_nudo_critico_valida_hito`: `CREATE TRIGGER trg_caso_nudo_critico_valida_hito BEFORE INSERT OR UPDATE OF hito_id, compromiso_id ON core.caso_nudo_critico FOR EACH ROW EXECUTE FUNCTION core.caso_nudo_critico_valida_hito()`

### `core.caso_regiones` (129 filas)
- **Columnas:** `caso_id` (uuid NOT NULL), `region_id` (integer NOT NULL), `es_principal` (boolean NOT NULL)
- **Constraints:**
  - `caso_regiones_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `caso_regiones_region_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (region_id) REFERENCES core.regiones(id)`
  - `caso_regiones_caso_id_not_null` (n): `NOT NULL caso_id`
  - `caso_regiones_es_principal_not_null` (n): `NOT NULL es_principal`
  - `caso_regiones_region_id_not_null` (n): `NOT NULL region_id`
  - `caso_regiones_pkey` (PRIMARY_KEY): `PRIMARY KEY (caso_id, region_id)`

### `core.casos` (92 filas)
- **Columnas:** `id` (uuid NOT NULL), `entidad_id` (smallint NOT NULL), `codigo_caso` (character varying NOT NULL), `nombre_caso` (character varying NOT NULL), `distrito_principal_id` (integer), `subsector_id` (integer NOT NULL), `tematica_id` (integer), `unidad_responsable_id` (integer NOT NULL), `punto_focal_usuario_id` (uuid), `nivel_conflicto_id` (smallint), `nivel_riesgo_id` (smallint NOT NULL), `prioridad_id` (smallint), `estado_id` (smallint NOT NULL), `descripcion_riesgo` (text), `latitud` (numeric), `longitud` (numeric), `fecha_inicio` (date), `fecha_cierre` (date), `fecha_ultima_actualizacion` (timestamp with time zone NOT NULL), `fuente_original` (character varying), `es_seed_historico` (boolean NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid), `origen_dato` (character varying NOT NULL), `confidence` (numeric), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `ciclo_intervencion_id` (smallint), `pct_avance` (numeric), `resumen_ejecutivo` (text), `region_principal_id` (integer), `provincia_principal_id` (integer), `fecha_reapertura` (date), `n_reaperturas` (smallint NOT NULL), `motivo_cierre` (text), `link_reporte_pdf` (character varying), `codigo_legado` (character varying), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `anulacion_id` (uuid), `motivo_anulacion` (text), `estado_actualizacion` (character varying), `nivel_riesgo_inicial_id` (smallint), `link_analisis_caso` (character varying), `enlace_analisis` (character varying), `priorizado` (boolean NOT NULL), `alcance_override` (smallint)
- **Constraints:**
  - `casos_confidence_check` (CHECK): `CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))`
  - `casos_fuente_original_check` (CHECK): `CHECK (((fuente_original)::text = ANY (ARRAY[('avisa_historico'::character varying)::text, ('whatsapp'::character varying)::text, ('acta'::character varying)::text, ('audio'::character varying)::text, ('manual'::character varying)::text])))`
  - `casos_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('KAG'::character varying)::text, ('WORKFLOW'::character varying)::text, ('AVISA_HISTORICO'::character varying)::text, ('WHATSAPP'::character varying)::text])))`
  - `casos_pct_avance_check` (CHECK): `CHECK (((pct_avance >= (0)::numeric) AND (pct_avance <= (100)::numeric)))`
  - `chk_casos_estado_actualizacion` (CHECK): `CHECK (((estado_actualizacion)::text = ANY ((ARRAY['Actualizado'::character varying, 'En proceso'::character varying, 'Pendiente'::character varying, 'No aplica'::character varying])::text[])))`
  - `casos_alcance_override_fkey` (FOREIGN_KEY): `FOREIGN KEY (alcance_override) REFERENCES core.cat_alcances_geograficos(id)`
  - `casos_anulado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `casos_ciclo_intervencion_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (ciclo_intervencion_id) REFERENCES core.cat_ciclos_intervencion(id)`
  - `casos_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `casos_distrito_principal_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (distrito_principal_id) REFERENCES core.distritos(id)`
  - `casos_entidad_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (entidad_id) REFERENCES core.entidades(id)`
  - `casos_estado_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (estado_id) REFERENCES core.cat_estados_caso(id)`
  - `casos_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `casos_nivel_conflicto_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_conflicto_id) REFERENCES core.cat_niveles_conflicto(id)`
  - `casos_nivel_riesgo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_riesgo_id) REFERENCES core.cat_niveles_riesgo(id)`
  - `casos_nivel_riesgo_inicial_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_riesgo_inicial_id) REFERENCES core.cat_niveles_riesgo(id)`
  - `casos_prioridad_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (prioridad_id) REFERENCES core.cat_prioridades_atencion(id)`
  - `casos_provincia_principal_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (provincia_principal_id) REFERENCES core.provincias(id)`
  - `casos_punto_focal_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (punto_focal_usuario_id) REFERENCES core.usuarios(id)`
  - `casos_region_principal_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (region_principal_id) REFERENCES core.regiones(id)`
  - `casos_subsector_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (subsector_id) REFERENCES core.cat_subsectores(id)`
  - `casos_tematica_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tematica_id) REFERENCES core.cat_tematicas(id)`
  - `casos_unidad_responsable_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (unidad_responsable_id) REFERENCES core.cat_unidades_organicas(id)`
  - `casos_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `casos_codigo_caso_not_null` (n): `NOT NULL codigo_caso`
  - `casos_created_at_not_null` (n): `NOT NULL created_at`
  - `casos_entidad_id_not_null` (n): `NOT NULL entidad_id`
  - `casos_es_seed_historico_not_null` (n): `NOT NULL es_seed_historico`
  - `casos_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `casos_estado_id_not_null` (n): `NOT NULL estado_id`
  - `casos_fecha_ultima_actualizacion_not_null` (n): `NOT NULL fecha_ultima_actualizacion`
  - `casos_id_not_null` (n): `NOT NULL id`
  - `casos_n_reaperturas_not_null` (n): `NOT NULL n_reaperturas`
  - `casos_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `casos_nivel_riesgo_id_not_null` (n): `NOT NULL nivel_riesgo_id`
  - `casos_nombre_caso_not_null` (n): `NOT NULL nombre_caso`
  - `casos_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `casos_priorizado_not_null` (n): `NOT NULL priorizado`
  - `casos_subsector_id_not_null` (n): `NOT NULL subsector_id`
  - `casos_unidad_responsable_id_not_null` (n): `NOT NULL unidad_responsable_id`
  - `casos_updated_at_not_null` (n): `NOT NULL updated_at`
  - `casos_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `casos_codigo_caso_key` (UNIQUE): `UNIQUE (codigo_caso)`
  - `casos_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.casos FOR EACH ROW EXECUTE FUNCTION core.set_audit()`
  - `trg_caso_historial`: `CREATE TRIGGER trg_caso_historial AFTER INSERT OR UPDATE ON core.casos FOR EACH ROW EXECUTE FUNCTION core.caso_historial()`
  - `trg_caso_nace`: `CREATE TRIGGER trg_caso_nace AFTER INSERT ON core.casos FOR EACH ROW EXECUTE FUNCTION kag.caso_nace()`
  - `trg_caso_renombra`: `CREATE TRIGGER trg_caso_renombra AFTER UPDATE OF nombre_caso ON core.casos FOR EACH ROW EXECUTE FUNCTION kag.caso_renombra()`
  - `trg_casos_touch_actualizacion`: `CREATE TRIGGER trg_casos_touch_actualizacion BEFORE UPDATE ON core.casos FOR EACH ROW EXECUTE FUNCTION core.casos_touch_actualizacion()`

### `core.casos_actores` (287 filas)
- **Columnas:** `caso_id` (uuid NOT NULL), `actor_id` (uuid NOT NULL), `nivel_influencia` (smallint), `posicion` (character varying), `rol_en_caso` (character varying), `vigente_desde` (date), `vigente_hasta` (date), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `motivo_anulacion` (text), `created_at` (timestamp with time zone NOT NULL), `created_by` (uuid)
- **Constraints:**
  - `casos_actores_nivel_influencia_check` (CHECK): `CHECK (((nivel_influencia >= 1) AND (nivel_influencia <= 100)))`
  - `casos_actores_posicion_guia_check` (CHECK): `CHECK (((posicion IS NULL) OR ((posicion)::text = ANY ((ARRAY['Dialogante'::character varying, 'Legitimante'::character varying, 'Conflictivo'::character varying, 'Apoyo'::character varying, 'Oposicion'::character varying, 'Neutral'::character varying, 'No_dialogante'::character varying])::text[]))))`
  - `chk_casos_actores_vigencia` (CHECK): `CHECK (((vigente_hasta IS NULL) OR (vigente_desde IS NULL) OR (vigente_hasta >= vigente_desde)))`
  - `casos_actores_actor_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_id) REFERENCES core.actores(actor_uid)`
  - `casos_actores_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `fk_casos_actores_anulado_por` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `fk_casos_actores_created_by` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `casos_actores_actor_id_not_null` (n): `NOT NULL actor_id`
  - `casos_actores_caso_id_not_null` (n): `NOT NULL caso_id`
  - `casos_actores_created_at_not_null` (n): `NOT NULL created_at`
  - `casos_actores_pkey` (PRIMARY_KEY): `PRIMARY KEY (caso_id, actor_id)`
- **Triggers:**
  - `trg_caso_actor_nace`: `CREATE TRIGGER trg_caso_actor_nace AFTER INSERT ON core.casos_actores FOR EACH ROW EXECUTE FUNCTION kag.caso_actor_nace()`

### `core.cat_alcances_alerta` (3 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL)
- **Constraints:**
  - `cat_alcances_alerta_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_alcances_alerta_id_not_null` (n): `NOT NULL id`
  - `cat_alcances_alerta_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_alcances_alerta_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_alcances_geograficos` (5 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL)
- **Constraints:**
  - `cat_alcances_geograficos_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_alcances_geograficos_id_not_null` (n): `NOT NULL id`
  - `cat_alcances_geograficos_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_alcances_geograficos_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_ciclos_intervencion` (5 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre` (character varying NOT NULL), `codigo_legado` (character varying)
- **Constraints:**
  - `cat_ciclos_intervencion_id_not_null` (n): `NOT NULL id`
  - `cat_ciclos_intervencion_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_ciclos_intervencion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_ciclos_intervencion_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_ciclos_intervencion_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_clasificacion` (3 filas)
- **Columnas:** `nivel` (smallint NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `cat_clasificacion_nivel_not_null` (n): `NOT NULL nivel`
  - `cat_clasificacion_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_clasificacion_pkey` (PRIMARY_KEY): `PRIMARY KEY (nivel)`
  - `cat_clasificacion_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_especies` (39 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre_comun` (character varying NOT NULL), `nombre_cientifico` (character varying), `familia` (character varying), `grupo_biologico` (character varying), `ambito` (character varying), `codigo_legado` (character varying), `nombre_cientifico_legado` (character varying)
- **Constraints:**
  - `cat_especies_id_not_null` (n): `NOT NULL id`
  - `cat_especies_nombre_comun_not_null` (n): `NOT NULL nombre_comun`
  - `cat_especies_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_especies_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_especies_nombre_comun_key` (UNIQUE): `UNIQUE (nombre_comun)`

### `core.cat_estados_caso` (3 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `es_activo` (boolean NOT NULL)
- **Constraints:**
  - `cat_estados_caso_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_estados_caso_es_activo_not_null` (n): `NOT NULL es_activo`
  - `cat_estados_caso_id_not_null` (n): `NOT NULL id`
  - `cat_estados_caso_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_estados_caso_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_estados_compromiso` (4 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `categoria` (character varying NOT NULL), `es_terminal` (boolean NOT NULL)
- **Constraints:**
  - `cat_estados_compromiso_categoria_check` (CHECK): `CHECK (((categoria)::text = ANY (ARRAY[('Abierto'::character varying)::text, ('Cerrado'::character varying)::text])))`
  - `cat_estados_compromiso_categoria_not_null` (n): `NOT NULL categoria`
  - `cat_estados_compromiso_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_estados_compromiso_es_terminal_not_null` (n): `NOT NULL es_terminal`
  - `cat_estados_compromiso_id_not_null` (n): `NOT NULL id`
  - `cat_estados_compromiso_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_estados_compromiso_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_estados_hito` (4 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `es_terminal` (boolean NOT NULL)
- **Constraints:**
  - `cat_estados_hito_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_estados_hito_es_terminal_not_null` (n): `NOT NULL es_terminal`
  - `cat_estados_hito_id_not_null` (n): `NOT NULL id`
  - `cat_estados_hito_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_estados_hito_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_estados_integracion` (8 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `es_terminal` (boolean NOT NULL)
- **Constraints:**
  - `cat_estados_integracion_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_estados_integracion_es_terminal_not_null` (n): `NOT NULL es_terminal`
  - `cat_estados_integracion_id_not_null` (n): `NOT NULL id`
  - `cat_estados_integracion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_estados_integracion_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_estados_sugerencia` (5 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `etiqueta` (character varying NOT NULL), `categoria` (character varying NOT NULL), `es_terminal` (boolean NOT NULL), `orden` (smallint NOT NULL)
- **Constraints:**
  - `cat_estados_sugerencia_categoria_check` (CHECK): `CHECK (((categoria)::text = ANY ((ARRAY['sin_decision'::character varying, 'decidida'::character varying])::text[])))`
  - `cat_estados_sugerencia_categoria_not_null` (n): `NOT NULL categoria`
  - `cat_estados_sugerencia_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_estados_sugerencia_es_terminal_not_null` (n): `NOT NULL es_terminal`
  - `cat_estados_sugerencia_etiqueta_not_null` (n): `NOT NULL etiqueta`
  - `cat_estados_sugerencia_id_not_null` (n): `NOT NULL id`
  - `cat_estados_sugerencia_orden_not_null` (n): `NOT NULL orden`
  - `cat_estados_sugerencia_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_estados_sugerencia_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_factores_contexto` (5 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `cat_factores_contexto_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_factores_contexto_id_not_null` (n): `NOT NULL id`
  - `cat_factores_contexto_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_factores_contexto_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_factores_contexto_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_mapeo_estado_externo` (3 filas)
- **Columnas:** `id` (smallint NOT NULL), `sistema_destino` (character varying NOT NULL), `estado_local` (character varying NOT NULL), `estado_externo` (character varying NOT NULL)
- **Constraints:**
  - `cat_mapeo_estado_externo_estado_externo_not_null` (n): `NOT NULL estado_externo`
  - `cat_mapeo_estado_externo_estado_local_not_null` (n): `NOT NULL estado_local`
  - `cat_mapeo_estado_externo_id_not_null` (n): `NOT NULL id`
  - `cat_mapeo_estado_externo_sistema_destino_not_null` (n): `NOT NULL sistema_destino`
  - `cat_mapeo_estado_externo_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_mapeo_estado_externo_sistema_destino_estado_local_key` (UNIQUE): `UNIQUE (sistema_destino, estado_local)`

### `core.cat_naturalezas_caso` (2 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `descripcion` (text)
- **Constraints:**
  - `cat_naturalezas_caso_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_naturalezas_caso_id_not_null` (n): `NOT NULL id`
  - `cat_naturalezas_caso_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_naturalezas_caso_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_nivel_identificacion` (5 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `descripcion` (character varying NOT NULL)
- **Constraints:**
  - `cat_nivel_identificacion_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_nivel_identificacion_descripcion_not_null` (n): `NOT NULL descripcion`
  - `cat_nivel_identificacion_id_not_null` (n): `NOT NULL id`
  - `cat_nivel_identificacion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_nivel_identificacion_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_niveles_alerta` (4 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre` (character varying NOT NULL), `descripcion` (text), `categoria` (character varying), `sla_horas` (smallint), `codigo_legado` (character varying)
- **Constraints:**
  - `cat_niveles_alerta_categoria_check` (CHECK): `CHECK (((categoria)::text = ANY (ARRAY[('Reactivo'::character varying)::text, ('Preventivo'::character varying)::text])))`
  - `cat_niveles_alerta_id_not_null` (n): `NOT NULL id`
  - `cat_niveles_alerta_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_niveles_alerta_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_niveles_alerta_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_niveles_alerta_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_niveles_conflicto` (4 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL), `orden` (smallint NOT NULL)
- **Constraints:**
  - `cat_niveles_conflicto_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_niveles_conflicto_id_not_null` (n): `NOT NULL id`
  - `cat_niveles_conflicto_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_niveles_conflicto_orden_not_null` (n): `NOT NULL orden`
  - `cat_niveles_conflicto_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_niveles_conflicto_codigo_key` (UNIQUE): `UNIQUE (codigo)`
- **Triggers:**
  - `trg_bloquear_niveles_conflicto`: `CREATE TRIGGER trg_bloquear_niveles_conflicto BEFORE INSERT OR DELETE OR UPDATE ON core.cat_niveles_conflicto FOR EACH ROW EXECUTE FUNCTION core.bloquear_escritura_directa()`

### `core.cat_niveles_riesgo` (3 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `orden` (smallint NOT NULL)
- **Constraints:**
  - `cat_niveles_riesgo_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_niveles_riesgo_id_not_null` (n): `NOT NULL id`
  - `cat_niveles_riesgo_orden_not_null` (n): `NOT NULL orden`
  - `cat_niveles_riesgo_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_niveles_riesgo_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_perfiles_actor` (3 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre` (character varying NOT NULL), `codigo_legado` (character varying)
- **Constraints:**
  - `cat_perfiles_actor_id_not_null` (n): `NOT NULL id`
  - `cat_perfiles_actor_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_perfiles_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_perfiles_actor_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_perfiles_actor_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_pip_etapas` (12 filas)
- **Columnas:** `id` (smallint NOT NULL), `fase_id` (smallint NOT NULL), `numero` (smallint NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `cat_pip_etapas_fase_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (fase_id) REFERENCES core.cat_pip_fases(id)`
  - `cat_pip_etapas_fase_id_not_null` (n): `NOT NULL fase_id`
  - `cat_pip_etapas_id_not_null` (n): `NOT NULL id`
  - `cat_pip_etapas_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_pip_etapas_numero_not_null` (n): `NOT NULL numero`
  - `cat_pip_etapas_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_pip_etapas_fase_id_numero_key` (UNIQUE): `UNIQUE (fase_id, numero)`

### `core.cat_pip_fases` (6 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre` (character varying NOT NULL), `orden` (smallint NOT NULL)
- **Constraints:**
  - `cat_pip_fases_id_not_null` (n): `NOT NULL id`
  - `cat_pip_fases_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_pip_fases_orden_not_null` (n): `NOT NULL orden`
  - `cat_pip_fases_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_pip_fases_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_prioridades_alerta` (4 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `sla_horas` (smallint), `es_grave` (boolean NOT NULL)
- **Constraints:**
  - `cat_prioridades_alerta_grave_con_plazo` (CHECK): `CHECK (((NOT es_grave) OR (sla_horas IS NOT NULL)))`
  - `cat_prioridades_alerta_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_prioridades_alerta_es_grave_not_null` (n): `NOT NULL es_grave`
  - `cat_prioridades_alerta_id_not_null` (n): `NOT NULL id`
  - `cat_prioridades_alerta_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_prioridades_alerta_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_prioridades_atencion` (3 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `orden` (smallint NOT NULL)
- **Constraints:**
  - `cat_prioridades_atencion_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_prioridades_atencion_id_not_null` (n): `NOT NULL id`
  - `cat_prioridades_atencion_orden_not_null` (n): `NOT NULL orden`
  - `cat_prioridades_atencion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_prioridades_atencion_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_privilegio` (1 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL), `descripcion` (text), `requiere_motivo` (boolean NOT NULL)
- **Constraints:**
  - `cat_privilegio_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_privilegio_id_not_null` (n): `NOT NULL id`
  - `cat_privilegio_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_privilegio_requiere_motivo_not_null` (n): `NOT NULL requiere_motivo`
  - `cat_privilegio_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_privilegio_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_roles_actor` (4 filas)
- **Columnas:** `id` (integer NOT NULL), `nombre` (character varying NOT NULL), `codigo_legado` (character varying)
- **Constraints:**
  - `cat_roles_actor_id_not_null` (n): `NOT NULL id`
  - `cat_roles_actor_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_roles_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_roles_actor_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_roles_actor_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_roles_funcionales` (4 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre` (character varying NOT NULL), `descripcion` (text), `codigo_legado` (character varying)
- **Constraints:**
  - `cat_roles_funcionales_id_not_null` (n): `NOT NULL id`
  - `cat_roles_funcionales_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_roles_funcionales_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_roles_funcionales_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_roles_funcionales_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_subsectores` (3 filas)
- **Columnas:** `id` (integer NOT NULL), `nombre` (character varying NOT NULL), `codigo_legado` (character varying), `id_area_legado` (character varying)
- **Constraints:**
  - `cat_subsectores_id_not_null` (n): `NOT NULL id`
  - `cat_subsectores_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_subsectores_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_subsectores_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_subsectores_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_tematicas` (6 filas)
- **Columnas:** `id` (integer NOT NULL), `nombre` (character varying NOT NULL), `descripcion` (text), `descripcion_legado` (text), `codigo_legado` (character varying), `nota_calidad` (text)
- **Constraints:**
  - `cat_tematicas_id_not_null` (n): `NOT NULL id`
  - `cat_tematicas_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_tematicas_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tematicas_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_tematicas_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_tipos_actor` (3 filas)
- **Columnas:** `id` (integer NOT NULL), `nombre` (character varying NOT NULL), `codigo_legado` (character varying)
- **Constraints:**
  - `cat_tipos_actor_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_actor_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_tipos_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_actor_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_tipos_actor_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_tipos_cambio_caso` (6 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre` (character varying NOT NULL), `descripcion` (text), `codigo_legado` (character varying)
- **Constraints:**
  - `cat_tipos_cambio_caso_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_cambio_caso_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_tipos_cambio_caso_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_cambio_caso_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_tipos_cambio_caso_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_tipos_capacitacion` (4 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `cat_tipos_capacitacion_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_capacitacion_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_tipos_capacitacion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_capacitacion_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_tipos_documento` (17 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL), `anexo_numero` (smallint), `esquema_json` (jsonb)
- **Constraints:**
  - `cat_tipos_documento_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_tipos_documento_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_documento_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_tipos_documento_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_documento_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_tipos_espacio_dialogo` (7 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `cat_tipos_espacio_dialogo_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_espacio_dialogo_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_tipos_espacio_dialogo_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_espacio_dialogo_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_tipos_fuente_integracion` (21 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `cat_tipos_fuente_integracion_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_tipos_fuente_integracion_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_fuente_integracion_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_tipos_fuente_integracion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_fuente_integracion_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_tipos_hecho` (7 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `cat_tipos_hecho_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_hecho_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_tipos_hecho_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_hecho_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_tipos_organizacion` (7 filas)
- **Columnas:** `id` (smallint NOT NULL), `nombre` (character varying NOT NULL), `codigo_legado` (character varying)
- **Constraints:**
  - `cat_tipos_organizacion_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_organizacion_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_tipos_organizacion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_organizacion_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `cat_tipos_organizacion_nombre_key` (UNIQUE): `UNIQUE (nombre)`

### `core.cat_tipos_reunion` (4 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL)
- **Constraints:**
  - `cat_tipos_reunion_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_tipos_reunion_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_reunion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_reunion_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_tipos_sugerencia` (8 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `etiqueta` (character varying NOT NULL), `orden` (smallint NOT NULL)
- **Constraints:**
  - `cat_tipos_sugerencia_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_tipos_sugerencia_etiqueta_not_null` (n): `NOT NULL etiqueta`
  - `cat_tipos_sugerencia_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_sugerencia_orden_not_null` (n): `NOT NULL orden`
  - `cat_tipos_sugerencia_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_sugerencia_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.cat_unidades_organicas` (86 filas)
- **Columnas:** `id` (integer NOT NULL), `entidad_id` (smallint NOT NULL), `siglas` (character varying NOT NULL), `nombre_completo` (character varying NOT NULL), `padre_id` (integer), `codigo_legado_area` (character varying), `codigo_legado_unidad` (character varying), `estado` (character varying)
- **Constraints:**
  - `cat_unidades_organicas_entidad_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (entidad_id) REFERENCES core.entidades(id)`
  - `cat_unidades_organicas_padre_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (padre_id) REFERENCES core.cat_unidades_organicas(id)`
  - `cat_unidades_organicas_entidad_id_not_null` (n): `NOT NULL entidad_id`
  - `cat_unidades_organicas_id_not_null` (n): `NOT NULL id`
  - `cat_unidades_organicas_nombre_completo_not_null` (n): `NOT NULL nombre_completo`
  - `cat_unidades_organicas_siglas_not_null` (n): `NOT NULL siglas`
  - `cat_unidades_organicas_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_unidades_organicas_codigo_legado_area_key` (UNIQUE): `UNIQUE (codigo_legado_area)`
  - `cat_unidades_organicas_codigo_legado_unidad_key` (UNIQUE): `UNIQUE (codigo_legado_unidad)`
  - `cat_unidades_organicas_entidad_id_siglas_key` (UNIQUE): `UNIQUE (entidad_id, siglas)`

### `core.compromiso_colaboradores` (0 filas)
- **Columnas:** `compromiso_id` (uuid NOT NULL), `actor_uid` (uuid NOT NULL)
- **Constraints:**
  - `compromiso_colaboradores_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid)`
  - `compromiso_colaboradores_compromiso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (compromiso_id) REFERENCES core.compromisos(id) ON DELETE CASCADE`
  - `compromiso_colaboradores_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `compromiso_colaboradores_compromiso_id_not_null` (n): `NOT NULL compromiso_id`
  - `compromiso_colaboradores_pkey` (PRIMARY_KEY): `PRIMARY KEY (compromiso_id, actor_uid)`

### `core.compromiso_demandas` (18 filas)
- **Columnas:** `compromiso_id` (uuid NOT NULL), `demanda_id` (uuid NOT NULL), `es_principal` (boolean NOT NULL), `orden` (smallint NOT NULL), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `compromiso_demandas_compromiso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (compromiso_id) REFERENCES core.compromisos(id) ON DELETE CASCADE`
  - `compromiso_demandas_demanda_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (demanda_id) REFERENCES core.demandas(id) ON DELETE CASCADE`
  - `compromiso_demandas_compromiso_id_not_null` (n): `NOT NULL compromiso_id`
  - `compromiso_demandas_created_at_not_null` (n): `NOT NULL created_at`
  - `compromiso_demandas_demanda_id_not_null` (n): `NOT NULL demanda_id`
  - `compromiso_demandas_es_principal_not_null` (n): `NOT NULL es_principal`
  - `compromiso_demandas_orden_not_null` (n): `NOT NULL orden`
  - `compromiso_demandas_pkey` (PRIMARY_KEY): `PRIMARY KEY (compromiso_id, demanda_id)`

### `core.compromiso_distritos` (0 filas)
- **Columnas:** `compromiso_id` (uuid NOT NULL), `distrito_id` (integer NOT NULL)
- **Constraints:**
  - `compromiso_distritos_compromiso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (compromiso_id) REFERENCES core.compromisos(id) ON DELETE CASCADE`
  - `compromiso_distritos_distrito_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (distrito_id) REFERENCES core.distritos(id)`
  - `compromiso_distritos_compromiso_id_not_null` (n): `NOT NULL compromiso_id`
  - `compromiso_distritos_distrito_id_not_null` (n): `NOT NULL distrito_id`
  - `compromiso_distritos_pkey` (PRIMARY_KEY): `PRIMARY KEY (compromiso_id, distrito_id)`

### `core.compromiso_evento` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `compromiso_id` (uuid NOT NULL), `tipo` (character varying NOT NULL), `detalle` (jsonb), `usuario_id` (uuid), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `compromiso_evento_compromiso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (compromiso_id) REFERENCES core.compromisos(id) ON DELETE CASCADE`
  - `fk_compromiso_evento_usuario_id` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `compromiso_evento_compromiso_id_not_null` (n): `NOT NULL compromiso_id`
  - `compromiso_evento_created_at_not_null` (n): `NOT NULL created_at`
  - `compromiso_evento_id_not_null` (n): `NOT NULL id`
  - `compromiso_evento_tipo_not_null` (n): `NOT NULL tipo`
  - `compromiso_evento_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.compromiso_pip` (0 filas)
- **Columnas:** `compromiso_id` (uuid NOT NULL), `codigo_snip` (character varying), `codigo_unificado` (character varying), `denominacion` (text), `unidad_formuladora` (character varying), `unidad_ejecutora` (character varying), `etapa_id` (smallint), `monto_total` (numeric), `pim` (numeric), `devengado` (numeric), `devengado_acumulado` (numeric)
- **Constraints:**
  - `compromiso_pip_compromiso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (compromiso_id) REFERENCES core.compromisos(id) ON DELETE CASCADE`
  - `compromiso_pip_etapa_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (etapa_id) REFERENCES core.cat_pip_etapas(id)`
  - `compromiso_pip_compromiso_id_not_null` (n): `NOT NULL compromiso_id`
  - `compromiso_pip_pkey` (PRIMARY_KEY): `PRIMARY KEY (compromiso_id)`

### `core.compromisos` (56 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo_compromiso` (character varying NOT NULL), `caso_id` (uuid NOT NULL), `reunion_id` (uuid), `documento_origen_id` (uuid), `unidad_responsable_id` (integer NOT NULL), `alcance_id` (smallint), `tematica_id` (integer), `fecha_inicio` (date NOT NULL), `accion_compromiso` (text NOT NULL), `tipo_compromiso` (character varying NOT NULL), `nivel_gobierno` (character varying), `estado_id` (smallint NOT NULL), `redefinido_de_id` (uuid), `evidencia_cumplimiento_uri` (character varying), `atiende_brecha_genero` (boolean NOT NULL), `criterios_smart` (jsonb), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid), `origen_dato` (character varying NOT NULL), `confidence` (numeric), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `anulacion_id` (uuid), `motivo_anulacion` (text), `demanda_id` (uuid), `punto_focal_usuario_id` (uuid), `punto_focal_texto` (character varying), `clasificacion_alcance` (character varying), `formal_verbal` (character varying), `asumido_ministro` (boolean NOT NULL)
- **Constraints:**
  - `chk_compromisos_clasificacion_alcance` (CHECK): `CHECK (((clasificacion_alcance)::text = ANY ((ARRAY['progresivo_parcial'::character varying, 'entendimiento_operativo'::character varying, 'condicionado'::character varying])::text[])))`
  - `chk_compromisos_formal_verbal` (CHECK): `CHECK (((formal_verbal)::text = ANY ((ARRAY['formal'::character varying, 'verbal'::character varying])::text[])))`
  - `compromisos_codigo_compromiso_check` (CHECK): `CHECK (((codigo_compromiso)::text ~ '_COMP[0-9]{3}$'::text))`
  - `compromisos_confidence_check` (CHECK): `CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))`
  - `compromisos_nivel_gobierno_check` (CHECK): `CHECK (((nivel_gobierno)::text = ANY (ARRAY[('Nacional'::character varying)::text, ('Regional'::character varying)::text, ('Local'::character varying)::text, ('Empresa'::character varying)::text, ('Sociedad_Civil'::character varying)::text])))`
  - `compromisos_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('KAG'::character varying)::text, ('WORKFLOW'::character varying)::text, ('AVISA_HISTORICO'::character varying)::text, ('WHATSAPP'::character varying)::text])))`
  - `compromisos_tipo_compromiso_check` (CHECK): `CHECK (((tipo_compromiso)::text = ANY (ARRAY[('Actividad'::character varying)::text, ('PIP'::character varying)::text])))`
  - `compromisos_alcance_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alcance_id) REFERENCES core.cat_alcances_geograficos(id)`
  - `compromisos_anulado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `compromisos_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `compromisos_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `compromisos_demanda_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (demanda_id) REFERENCES core.demandas(id)`
  - `compromisos_documento_origen_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (documento_origen_id) REFERENCES core.documentos(id)`
  - `compromisos_estado_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (estado_id) REFERENCES core.cat_estados_compromiso(id)`
  - `compromisos_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `compromisos_punto_focal_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (punto_focal_usuario_id) REFERENCES core.usuarios(id)`
  - `compromisos_redefinido_de_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (redefinido_de_id) REFERENCES core.compromisos(id)`
  - `compromisos_reunion_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (reunion_id) REFERENCES core.reuniones_dialogo(id)`
  - `compromisos_tematica_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tematica_id) REFERENCES core.cat_tematicas(id)`
  - `compromisos_unidad_responsable_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (unidad_responsable_id) REFERENCES core.cat_unidades_organicas(id)`
  - `compromisos_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `compromisos_accion_compromiso_not_null` (n): `NOT NULL accion_compromiso`
  - `compromisos_asumido_ministro_not_null` (n): `NOT NULL asumido_ministro`
  - `compromisos_atiende_brecha_genero_not_null` (n): `NOT NULL atiende_brecha_genero`
  - `compromisos_caso_id_not_null` (n): `NOT NULL caso_id`
  - `compromisos_codigo_compromiso_not_null` (n): `NOT NULL codigo_compromiso`
  - `compromisos_created_at_not_null` (n): `NOT NULL created_at`
  - `compromisos_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `compromisos_estado_id_not_null` (n): `NOT NULL estado_id`
  - `compromisos_fecha_inicio_not_null` (n): `NOT NULL fecha_inicio`
  - `compromisos_id_not_null` (n): `NOT NULL id`
  - `compromisos_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `compromisos_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `compromisos_tipo_compromiso_not_null` (n): `NOT NULL tipo_compromiso`
  - `compromisos_unidad_responsable_id_not_null` (n): `NOT NULL unidad_responsable_id`
  - `compromisos_updated_at_not_null` (n): `NOT NULL updated_at`
  - `compromisos_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `compromisos_codigo_compromiso_key` (UNIQUE): `UNIQUE (codigo_compromiso)`
  - `compromisos_redefinido_de_id_key` (UNIQUE): `UNIQUE (redefinido_de_id)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.compromisos FOR EACH ROW EXECUTE FUNCTION core.set_audit()`
  - `trg_chk_compromiso`: `CREATE TRIGGER trg_chk_compromiso BEFORE INSERT OR UPDATE ON core.compromisos FOR EACH ROW EXECUTE FUNCTION core.chk_compromiso()`

### `core.configuracion` (0 filas)
- **Columnas:** `clave` (character varying NOT NULL), `valor` (jsonb NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `updated_by` (uuid), `descripcion` (text)
- **Constraints:**
  - `fk_configuracion_updated_by` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `configuracion_clave_not_null` (n): `NOT NULL clave`
  - `configuracion_updated_at_not_null` (n): `NOT NULL updated_at`
  - `configuracion_valor_not_null` (n): `NOT NULL valor`
  - `configuracion_pkey` (PRIMARY_KEY): `PRIMARY KEY (clave)`

### `core.consulta_reniec` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `actor_uid` (uuid NOT NULL), `caso_id` (uuid), `consultado_por_usuario_id` (uuid NOT NULL), `motivo` (text NOT NULL), `fecha_consulta` (timestamp with time zone NOT NULL), `integracion_id` (uuid), `resultado_cifrado` (bytea NOT NULL), `resultado_hmac` (character NOT NULL), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `ck_consulta_reniec_confidencial` (CHECK): `CHECK ((nivel_clasificacion = 3))`
  - `ck_consulta_reniec_motivo` (CHECK): `CHECK ((length(btrim(motivo)) >= 15))`
  - `consulta_reniec_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid)`
  - `consulta_reniec_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `consulta_reniec_consultado_por_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (consultado_por_usuario_id) REFERENCES core.usuarios(id)`
  - `consulta_reniec_integracion_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (integracion_id) REFERENCES core.integraciones(id)`
  - `consulta_reniec_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `consulta_reniec_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `consulta_reniec_consultado_por_usuario_id_not_null` (n): `NOT NULL consultado_por_usuario_id`
  - `consulta_reniec_fecha_consulta_not_null` (n): `NOT NULL fecha_consulta`
  - `consulta_reniec_id_not_null` (n): `NOT NULL id`
  - `consulta_reniec_motivo_not_null` (n): `NOT NULL motivo`
  - `consulta_reniec_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `consulta_reniec_resultado_cifrado_not_null` (n): `NOT NULL resultado_cifrado`
  - `consulta_reniec_resultado_hmac_not_null` (n): `NOT NULL resultado_hmac`
  - `consulta_reniec_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
- **Triggers:**
  - `tg_consulta_reniec_auditar`: `CREATE TRIGGER tg_consulta_reniec_auditar AFTER INSERT ON core.consulta_reniec FOR EACH ROW EXECUTE FUNCTION core.tg_consulta_reniec_auditar()`
  - `tg_reniec_append_only_row`: `CREATE TRIGGER tg_reniec_append_only_row BEFORE DELETE OR UPDATE ON core.consulta_reniec FOR EACH ROW EXECUTE FUNCTION audit.tg_rechazar_mutacion()`
  - `tg_reniec_append_only_stmt`: `CREATE TRIGGER tg_reniec_append_only_stmt BEFORE DELETE OR UPDATE ON core.consulta_reniec FOR EACH STATEMENT EXECUTE FUNCTION audit.tg_rechazar_mutacion()`
  - `tg_reniec_append_only_truncate`: `CREATE TRIGGER tg_reniec_append_only_truncate BEFORE TRUNCATE ON core.consulta_reniec FOR EACH STATEMENT EXECUTE FUNCTION audit.tg_rechazar_mutacion()`

### `core.cronologia_vinculos` (0 filas)
- **Columnas:** `cronologia_id` (uuid NOT NULL), `alerta_id` (uuid), `documento_id` (uuid)
- **Constraints:**
  - `cronologia_vinculos_check` (CHECK): `CHECK ((num_nonnulls(alerta_id, documento_id) = 1))`
  - `cronologia_vinculos_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alerta_id) REFERENCES core.alertas_tempranas(id) ON DELETE CASCADE`
  - `cronologia_vinculos_cronologia_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (cronologia_id) REFERENCES core.caso_cronologia(id) ON DELETE CASCADE`
  - `cronologia_vinculos_documento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (documento_id) REFERENCES core.documentos(id)`
  - `cronologia_vinculos_cronologia_id_not_null` (n): `NOT NULL cronologia_id`

### `core.demandas` (229 filas)
- **Columnas:** `id` (uuid NOT NULL), `caso_id` (uuid), `problema_3p` (text), `propuesta_3p` (text), `pedido_3p` (text), `estado_atencion` (character varying NOT NULL), `motivo_no_atencion` (text), `fecha_vencimiento_respuesta` (date), `afecta_diferenciadamente_mujeres` (boolean NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid), `origen_dato` (character varying NOT NULL), `confidence` (numeric), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `descripcion_demanda` (text), `alerta_id` (uuid), `tematica_id` (integer), `fecha_registro` (date), `tipo_evidencia_legado` (character varying), `referencia_evidencia_legado` (character varying), `codigo_legado` (character varying), `documento_origen_id` (uuid), `codigo_padre_legado` (character varying), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `anulacion_id` (uuid), `motivo_anulacion` (text)
- **Constraints:**
  - `demandas_confidence_check` (CHECK): `CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))`
  - `demandas_estado_atencion_check` (CHECK): `CHECK (((estado_atencion)::text = ANY (ARRAY[('Pendiente'::character varying)::text, ('En proceso'::character varying)::text, ('Atendida'::character varying)::text, ('Desestimada'::character varying)::text])))`
  - `demandas_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('KAG'::character varying)::text, ('WORKFLOW'::character varying)::text, ('AVISA_HISTORICO'::character varying)::text, ('WHATSAPP'::character varying)::text])))`
  - `demandas_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alerta_id) REFERENCES core.alertas_tempranas(id) ON DELETE SET NULL`
  - `demandas_anulado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `demandas_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `demandas_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `demandas_documento_origen_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (documento_origen_id) REFERENCES core.documentos(id)`
  - `demandas_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `demandas_tematica_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tematica_id) REFERENCES core.cat_tematicas(id)`
  - `demandas_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `demandas_afecta_diferenciadamente_mujeres_not_null` (n): `NOT NULL afecta_diferenciadamente_mujeres`
  - `demandas_created_at_not_null` (n): `NOT NULL created_at`
  - `demandas_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `demandas_estado_atencion_not_null` (n): `NOT NULL estado_atencion`
  - `demandas_id_not_null` (n): `NOT NULL id`
  - `demandas_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `demandas_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `demandas_updated_at_not_null` (n): `NOT NULL updated_at`
  - `demandas_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `demandas_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.demandas FOR EACH ROW EXECUTE FUNCTION core.set_audit()`
  - `trg_demanda_nace`: `CREATE TRIGGER trg_demanda_nace AFTER INSERT ON core.demandas FOR EACH ROW EXECUTE FUNCTION kag.demanda_nace()`

### `core.demandas_actores` (141 filas)
- **Columnas:** `demanda_id` (uuid NOT NULL), `actor_id` (uuid NOT NULL), `rol_en_demanda` (character varying NOT NULL)
- **Constraints:**
  - `demandas_actores_rol_en_demanda_check` (CHECK): `CHECK (((rol_en_demanda)::text = ANY (ARRAY[('Formulador'::character varying)::text, ('Coadyuvante'::character varying)::text, ('Opositor'::character varying)::text, ('Afectado'::character varying)::text])))`
  - `demandas_actores_actor_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_id) REFERENCES core.actores(actor_uid)`
  - `demandas_actores_demanda_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (demanda_id) REFERENCES core.demandas(id) ON DELETE CASCADE`
  - `demandas_actores_actor_id_not_null` (n): `NOT NULL actor_id`
  - `demandas_actores_demanda_id_not_null` (n): `NOT NULL demanda_id`
  - `demandas_actores_rol_en_demanda_not_null` (n): `NOT NULL rol_en_demanda`
  - `demandas_actores_pkey` (PRIMARY_KEY): `PRIMARY KEY (demanda_id, actor_id)`
- **Triggers:**
  - `trg_demanda_actor_nace`: `CREATE TRIGGER trg_demanda_actor_nace AFTER INSERT ON core.demandas_actores FOR EACH ROW EXECUTE FUNCTION kag.demanda_actor_nace()`

### `core.demandas_evidencias` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `demanda_id` (uuid NOT NULL), `fuente_tipo` (character varying NOT NULL), `url_referencia` (character varying), `archivo_adjunto_url` (character varying), `fecha_incorporacion` (date NOT NULL)
- **Constraints:**
  - `demandas_evidencias_fuente_tipo_check` (CHECK): `CHECK (((fuente_tipo)::text = ANY (ARRAY[('Medios'::character varying)::text, ('Institucional'::character varying)::text, ('Relacionamiento'::character varying)::text])))`
  - `demandas_evidencias_demanda_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (demanda_id) REFERENCES core.demandas(id) ON DELETE CASCADE`
  - `demandas_evidencias_demanda_id_not_null` (n): `NOT NULL demanda_id`
  - `demandas_evidencias_fecha_incorporacion_not_null` (n): `NOT NULL fecha_incorporacion`
  - `demandas_evidencias_fuente_tipo_not_null` (n): `NOT NULL fuente_tipo`
  - `demandas_evidencias_id_not_null` (n): `NOT NULL id`
  - `demandas_evidencias_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.derivaciones_alerta` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `alerta_id` (uuid NOT NULL), `area_destino_id` (integer NOT NULL), `fecha_derivacion` (timestamp with time zone NOT NULL), `fecha_limite` (timestamp with time zone), `fecha_atencion` (timestamp with time zone), `estado_atencion` (character varying NOT NULL)
- **Constraints:**
  - `derivaciones_alerta_estado_atencion_check` (CHECK): `CHECK (((estado_atencion)::text = ANY (ARRAY[('Pendiente'::character varying)::text, ('En_atencion'::character varying)::text, ('Atendida'::character varying)::text])))`
  - `derivaciones_alerta_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alerta_id) REFERENCES core.alertas_tempranas(id) ON DELETE CASCADE`
  - `derivaciones_alerta_area_destino_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (area_destino_id) REFERENCES core.cat_unidades_organicas(id)`
  - `derivaciones_alerta_alerta_id_not_null` (n): `NOT NULL alerta_id`
  - `derivaciones_alerta_area_destino_id_not_null` (n): `NOT NULL area_destino_id`
  - `derivaciones_alerta_estado_atencion_not_null` (n): `NOT NULL estado_atencion`
  - `derivaciones_alerta_fecha_derivacion_not_null` (n): `NOT NULL fecha_derivacion`
  - `derivaciones_alerta_id_not_null` (n): `NOT NULL id`
  - `derivaciones_alerta_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
- **Triggers:**
  - `trg_deriv_limite`: `CREATE TRIGGER trg_deriv_limite BEFORE INSERT ON core.derivaciones_alerta FOR EACH ROW EXECUTE FUNCTION core.deriv_limite()`

### `core.distritos` (1891 filas)
- **Columnas:** `id` (integer NOT NULL), `provincia_id` (integer NOT NULL), `ubigeo` (character NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `distritos_ubigeo_check` (CHECK): `CHECK ((ubigeo ~ '^[0-9]{6}$'::text))`
  - `distritos_provincia_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (provincia_id) REFERENCES core.provincias(id)`
  - `distritos_id_not_null` (n): `NOT NULL id`
  - `distritos_nombre_not_null` (n): `NOT NULL nombre`
  - `distritos_provincia_id_not_null` (n): `NOT NULL provincia_id`
  - `distritos_ubigeo_not_null` (n): `NOT NULL ubigeo`
  - `distritos_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `distritos_provincia_id_nombre_key` (UNIQUE): `UNIQUE (provincia_id, nombre)`
  - `distritos_ubigeo_key` (UNIQUE): `UNIQUE (ubigeo)`

### `core.documento_actores` (70 filas)
- **Columnas:** `documento_id` (uuid NOT NULL), `actor_uid` (uuid NOT NULL), `rol` (character varying), `es_principal` (boolean NOT NULL)
- **Constraints:**
  - `documento_actores_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid)`
  - `documento_actores_documento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (documento_id) REFERENCES core.documentos(id) ON DELETE CASCADE`
  - `documento_actores_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `documento_actores_documento_id_not_null` (n): `NOT NULL documento_id`
  - `documento_actores_es_principal_not_null` (n): `NOT NULL es_principal`
  - `documento_actores_pkey` (PRIMARY_KEY): `PRIMARY KEY (documento_id, actor_uid)`

### `core.documento_extraccion` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `documento_id` (uuid NOT NULL), `tipo` (character varying NOT NULL), `estado` (character varying NOT NULL), `resultado_json` (jsonb), `texto` (text), `error` (text), `modelo` (character varying), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid)
- **Constraints:**
  - `documento_extraccion_estado_check` (CHECK): `CHECK (((estado)::text = ANY ((ARRAY['pendiente'::character varying, 'en_proceso'::character varying, 'listo'::character varying, 'error'::character varying, 'no_disponible'::character varying])::text[])))`
  - `documento_extraccion_tipo_check` (CHECK): `CHECK (((tipo)::text = ANY ((ARRAY['ocr'::character varying, 'temas'::character varying])::text[])))`
  - `documento_extraccion_documento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (documento_id) REFERENCES core.documentos(id) ON DELETE CASCADE`
  - `fk_documento_extraccion_created_by` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `documento_extraccion_created_at_not_null` (n): `NOT NULL created_at`
  - `documento_extraccion_documento_id_not_null` (n): `NOT NULL documento_id`
  - `documento_extraccion_estado_not_null` (n): `NOT NULL estado`
  - `documento_extraccion_id_not_null` (n): `NOT NULL id`
  - `documento_extraccion_tipo_not_null` (n): `NOT NULL tipo`
  - `documento_extraccion_updated_at_not_null` (n): `NOT NULL updated_at`
  - `documento_extraccion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.documento_lista_blanca` (9 filas)
- **Columnas:** `mime` (character varying NOT NULL), `extension` (character varying NOT NULL), `activo` (boolean NOT NULL), `nota` (text)
- **Constraints:**
  - `documento_lista_blanca_activo_not_null` (n): `NOT NULL activo`
  - `documento_lista_blanca_extension_not_null` (n): `NOT NULL extension`
  - `documento_lista_blanca_mime_not_null` (n): `NOT NULL mime`
  - `documento_lista_blanca_pkey` (PRIMARY_KEY): `PRIMARY KEY (mime)`

### `core.documento_version` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `documento_id` (uuid NOT NULL), `numero` (integer NOT NULL), `titulo` (character varying), `mime` (character varying), `tamano_bytes` (bigint), `contenido` (bytea), `url` (text), `hash_sha256` (character), `nota` (text), `creado_por` (uuid), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `documento_version_documento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (documento_id) REFERENCES core.documentos(id) ON DELETE CASCADE`
  - `fk_documento_version_creado_por` (FOREIGN_KEY): `FOREIGN KEY (creado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `documento_version_created_at_not_null` (n): `NOT NULL created_at`
  - `documento_version_documento_id_not_null` (n): `NOT NULL documento_id`
  - `documento_version_id_not_null` (n): `NOT NULL id`
  - `documento_version_numero_not_null` (n): `NOT NULL numero`
  - `documento_version_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `documento_version_documento_id_numero_key` (UNIQUE): `UNIQUE (documento_id, numero)`

### `core.documentos` (171 filas)
- **Columnas:** `id` (uuid NOT NULL), `tipo_id` (smallint NOT NULL), `codigo` (character varying), `caso_id` (uuid), `reunion_id` (uuid), `titulo` (character varying NOT NULL), `fecha` (date NOT NULL), `resumen_ejecutivo` (text), `contenido_json` (jsonb NOT NULL), `url_pdf` (character varying), `responsable_usuario_id` (uuid), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid), `origen_dato` (character varying NOT NULL), `confidence` (numeric), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `codigo_legado` (character varying), `estado` (character varying), `distrito_id` (integer), `url_lista` (character varying), `url_foto` (character varying), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `anulacion_id` (uuid), `motivo_anulacion` (text), `autor_usuario_id` (uuid), `autor_texto` (character varying), `contenido` (bytea), `mime` (character varying), `tamano_bytes` (bigint), `hash_sha256` (character)
- **Constraints:**
  - `chk_documentos_autor_excl` (CHECK): `CHECK ((num_nonnulls(autor_usuario_id, autor_texto) <= 1))`
  - `documentos_confidence_check` (CHECK): `CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))`
  - `documentos_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('KAG'::character varying)::text, ('WORKFLOW'::character varying)::text, ('AVISA_HISTORICO'::character varying)::text, ('WHATSAPP'::character varying)::text])))`
  - `documentos_anulado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `documentos_autor_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (autor_usuario_id) REFERENCES core.usuarios(id)`
  - `documentos_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE SET NULL`
  - `documentos_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `documentos_distrito_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (distrito_id) REFERENCES core.distritos(id)`
  - `documentos_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `documentos_responsable_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (responsable_usuario_id) REFERENCES core.usuarios(id)`
  - `documentos_reunion_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (reunion_id) REFERENCES core.reuniones_dialogo(id)`
  - `documentos_tipo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_id) REFERENCES core.cat_tipos_documento(id)`
  - `documentos_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `documentos_contenido_json_not_null` (n): `NOT NULL contenido_json`
  - `documentos_created_at_not_null` (n): `NOT NULL created_at`
  - `documentos_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `documentos_fecha_not_null` (n): `NOT NULL fecha`
  - `documentos_id_not_null` (n): `NOT NULL id`
  - `documentos_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `documentos_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `documentos_tipo_id_not_null` (n): `NOT NULL tipo_id`
  - `documentos_titulo_not_null` (n): `NOT NULL titulo`
  - `documentos_updated_at_not_null` (n): `NOT NULL updated_at`
  - `documentos_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `documentos_codigo_key` (UNIQUE): `UNIQUE (codigo)`
  - `documentos_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.documentos FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.entidades` (71 filas)
- **Columnas:** `id` (smallint NOT NULL), `siglas` (character varying NOT NULL), `nombre` (character varying NOT NULL), `codigo_legado` (character varying), `nivel` (character varying), `estado` (character varying)
- **Constraints:**
  - `entidades_id_not_null` (n): `NOT NULL id`
  - `entidades_nombre_not_null` (n): `NOT NULL nombre`
  - `entidades_siglas_not_null` (n): `NOT NULL siglas`
  - `entidades_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `entidades_siglas_key` (UNIQUE): `UNIQUE (siglas)`

### `core.envios_comunicacion` (17 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo` (character varying), `fecha_envio` (timestamp with time zone NOT NULL), `canal` (character varying NOT NULL), `entidad_tipo` (character varying), `entidad_id` (uuid), `remitente_usuario_id` (uuid), `rol_remitente` (character varying), `destinatario_texto` (text), `url_pdf` (character varying), `resultado` (character varying), `observacion` (text), `id_externo` (character varying), `plantilla_codigo` (character varying), `estado_entrega` (character varying), `costo_estimado_usd` (numeric), `actualizado_en` (timestamp with time zone)
- **Constraints:**
  - `chk_envios_comunicacion_entidad_tipo` (CHECK): `CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = 'caso'::text)))`
  - `ck_envio_estado_entrega` (CHECK): `CHECK (((estado_entrega IS NULL) OR ((estado_entrega)::text = ANY (ARRAY['enviado'::text, 'entregado'::text, 'leido'::text, 'fallido'::text, 'sin_confirmar'::text]))))`
  - `envios_comunicacion_canal_check` (CHECK): `CHECK (((canal)::text = ANY (ARRAY[('Correo'::character varying)::text, ('WhatsApp'::character varying)::text, ('Otro'::character varying)::text])))`
  - `envios_comunicacion_remitente_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (remitente_usuario_id) REFERENCES core.usuarios(id)`
  - `envios_comunicacion_canal_not_null` (n): `NOT NULL canal`
  - `envios_comunicacion_fecha_envio_not_null` (n): `NOT NULL fecha_envio`
  - `envios_comunicacion_id_not_null` (n): `NOT NULL id`
  - `envios_comunicacion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `envios_comunicacion_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.feature_flags` (9 filas)
- **Columnas:** `codigo` (character varying NOT NULL), `descripcion` (text NOT NULL), `activo` (boolean NOT NULL), `activado_en` (timestamp with time zone), `activado_por` (uuid), `metadata_json` (jsonb)
- **Constraints:**
  - `feature_flags_activado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (activado_por) REFERENCES core.usuarios(id)`
  - `feature_flags_activo_not_null` (n): `NOT NULL activo`
  - `feature_flags_codigo_not_null` (n): `NOT NULL codigo`
  - `feature_flags_descripcion_not_null` (n): `NOT NULL descripcion`
  - `feature_flags_pkey` (PRIMARY_KEY): `PRIMARY KEY (codigo)`

### `core.flujo_definicion` (12 filas)
- **Columnas:** `id` (uuid NOT NULL), `tipo_flujo` (character varying NOT NULL), `orden` (smallint NOT NULL), `nombre` (character varying NOT NULL), `estado_resultante` (character varying NOT NULL), `rol_responsable` (character varying), `descripcion` (text), `codigo_legado` (character varying NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `flujo_definicion_orden_check` (CHECK): `CHECK ((orden > 0))`
  - `flujo_definicion_rol_responsable_formato` (CHECK): `CHECK (((rol_responsable)::text ~ '^[a-z_]+(,[a-z_]+)*$'::text))`
  - `flujo_definicion_tipo_flujo_check` (CHECK): `CHECK (((tipo_flujo)::text = ANY (ARRAY[('caso'::character varying)::text, ('reporte'::character varying)::text, ('alerta'::character varying)::text])))`
  - `flujo_definicion_codigo_legado_not_null` (n): `NOT NULL codigo_legado`
  - `flujo_definicion_created_at_not_null` (n): `NOT NULL created_at`
  - `flujo_definicion_estado_resultante_not_null` (n): `NOT NULL estado_resultante`
  - `flujo_definicion_id_not_null` (n): `NOT NULL id`
  - `flujo_definicion_nombre_not_null` (n): `NOT NULL nombre`
  - `flujo_definicion_orden_not_null` (n): `NOT NULL orden`
  - `flujo_definicion_tipo_flujo_not_null` (n): `NOT NULL tipo_flujo`
  - `flujo_definicion_updated_at_not_null` (n): `NOT NULL updated_at`
  - `flujo_definicion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `flujo_definicion_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `flujo_definicion_tipo_orden_key` (UNIQUE): `UNIQUE (tipo_flujo, orden)`
- **Triggers:**
  - `flujo_definicion_valida_rol`: `CREATE TRIGGER flujo_definicion_valida_rol BEFORE INSERT OR UPDATE OF rol_responsable ON core.flujo_definicion FOR EACH ROW EXECUTE FUNCTION core.tg_flujo_def_valida_rol()`

### `core.flujo_estado` (5 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL), `color_hex` (character varying NOT NULL), `es_final` (boolean NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `flujo_estado_color_hex_check` (CHECK): `CHECK (((color_hex)::text ~ '^#[0-9A-Fa-f]{6}$'::text))`
  - `flujo_estado_codigo_not_null` (n): `NOT NULL codigo`
  - `flujo_estado_color_hex_not_null` (n): `NOT NULL color_hex`
  - `flujo_estado_created_at_not_null` (n): `NOT NULL created_at`
  - `flujo_estado_es_final_not_null` (n): `NOT NULL es_final`
  - `flujo_estado_id_not_null` (n): `NOT NULL id`
  - `flujo_estado_nombre_not_null` (n): `NOT NULL nombre`
  - `flujo_estado_updated_at_not_null` (n): `NOT NULL updated_at`
  - `flujo_estado_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `flujo_estado_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.fuentes_evidencia` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `cronologia_id` (uuid NOT NULL), `tipo_fuente` (character varying NOT NULL), `url_referencia` (character varying), `nivel_confiabilidad` (character varying NOT NULL)
- **Constraints:**
  - `fuentes_evidencia_nivel_confiabilidad_check` (CHECK): `CHECK (((nivel_confiabilidad)::text = ANY (ARRAY[('Alto'::character varying)::text, ('Medio'::character varying)::text, ('Bajo'::character varying)::text])))`
  - `fuentes_evidencia_tipo_fuente_check` (CHECK): `CHECK (((tipo_fuente)::text = ANY (ARRAY[('Medios'::character varying)::text, ('Institucional'::character varying)::text, ('Relacionamiento'::character varying)::text])))`
  - `fuentes_evidencia_cronologia_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (cronologia_id) REFERENCES core.caso_cronologia(id) ON DELETE CASCADE`
  - `fuentes_evidencia_cronologia_id_not_null` (n): `NOT NULL cronologia_id`
  - `fuentes_evidencia_id_not_null` (n): `NOT NULL id`
  - `fuentes_evidencia_nivel_confiabilidad_not_null` (n): `NOT NULL nivel_confiabilidad`
  - `fuentes_evidencia_tipo_fuente_not_null` (n): `NOT NULL tipo_fuente`
  - `fuentes_evidencia_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.hitos_compromiso` (118 filas)
- **Columnas:** `id` (uuid NOT NULL), `compromiso_id` (uuid NOT NULL), `codigo_hito` (character varying NOT NULL), `descripcion_hito` (text NOT NULL), `estado_id` (smallint NOT NULL), `origen_dato` (character varying NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `anulacion_id` (uuid), `motivo_anulacion` (text), `responsable_usuario_id` (uuid), `responsable_texto` (character varying), `unidad_responsable_id` (integer), `updated_at` (timestamp with time zone), `updated_by` (uuid)
- **Constraints:**
  - `chk_hitos_compromiso_responsable_excl` (CHECK): `CHECK ((num_nonnulls(responsable_usuario_id, responsable_texto) <= 1))`
  - `hitos_compromiso_anulado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `hitos_compromiso_compromiso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (compromiso_id) REFERENCES core.compromisos(id) ON DELETE CASCADE`
  - `hitos_compromiso_estado_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (estado_id) REFERENCES core.cat_estados_hito(id)`
  - `hitos_compromiso_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `hitos_compromiso_responsable_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (responsable_usuario_id) REFERENCES core.usuarios(id)`
  - `hitos_compromiso_unidad_responsable_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (unidad_responsable_id) REFERENCES core.cat_unidades_organicas(id)`
  - `hitos_compromiso_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `hitos_compromiso_codigo_hito_not_null` (n): `NOT NULL codigo_hito`
  - `hitos_compromiso_compromiso_id_not_null` (n): `NOT NULL compromiso_id`
  - `hitos_compromiso_descripcion_hito_not_null` (n): `NOT NULL descripcion_hito`
  - `hitos_compromiso_estado_id_not_null` (n): `NOT NULL estado_id`
  - `hitos_compromiso_id_not_null` (n): `NOT NULL id`
  - `hitos_compromiso_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `hitos_compromiso_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `hitos_compromiso_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `hitos_compromiso_codigo_hito_key` (UNIQUE): `UNIQUE (codigo_hito)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.hitos_compromiso FOR EACH ROW EXECUTE FUNCTION core.set_audit()`
  - `trg_recalcular_estado_compromiso`: `CREATE TRIGGER trg_recalcular_estado_compromiso AFTER INSERT OR DELETE OR UPDATE OF estado_id, anulado_en, descripcion_hito, unidad_responsable_id ON core.hitos_compromiso FOR EACH ROW EXECUTE FUNCTION core.fn_recalcular_estado_compromiso()`

### `core.hitos_compromiso_estado_historico` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `hito_id` (uuid NOT NULL), `fecha_corte` (date NOT NULL), `estado_id` (smallint NOT NULL), `observacion` (text), `registrado_por` (uuid), `registrado_en` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `hitos_compromiso_estado_historico_estado_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (estado_id) REFERENCES core.cat_estados_hito(id)`
  - `hitos_compromiso_estado_historico_hito_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (hito_id) REFERENCES core.hitos_compromiso(id) ON DELETE CASCADE`
  - `hitos_compromiso_estado_historico_registrado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (registrado_por) REFERENCES core.usuarios(id)`
  - `hitos_compromiso_estado_historico_estado_id_not_null` (n): `NOT NULL estado_id`
  - `hitos_compromiso_estado_historico_fecha_corte_not_null` (n): `NOT NULL fecha_corte`
  - `hitos_compromiso_estado_historico_hito_id_not_null` (n): `NOT NULL hito_id`
  - `hitos_compromiso_estado_historico_id_not_null` (n): `NOT NULL id`
  - `hitos_compromiso_estado_historico_registrado_en_not_null` (n): `NOT NULL registrado_en`
  - `hitos_compromiso_estado_historico_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `hitos_compromiso_estado_historico_hito_id_fecha_corte_key` (UNIQUE): `UNIQUE (hito_id, fecha_corte)`
- **Triggers:**
  - `trg_sync_hito`: `CREATE TRIGGER trg_sync_hito AFTER INSERT OR UPDATE ON core.hitos_compromiso_estado_historico FOR EACH ROW EXECUTE FUNCTION core.sync_hito_estado()`

### `core.integraciones` (20 filas)
- **Columnas:** `id` (uuid NOT NULL), `sistema_origen` (character varying NOT NULL), `sistema_destino` (character varying NOT NULL), `entidad_origen_tipo` (character varying NOT NULL), `entidad_origen_id` (uuid NOT NULL), `entidad_destino_ref` (character varying), `tipo_sync` (character varying NOT NULL), `estado` (character varying NOT NULL), `workflow_state` (character varying), `ultima_sincronizacion` (timestamp with time zone), `metadata_json` (jsonb), `tipo_fuente_id` (smallint), `protocolo_sincronizacion` (character varying)
- **Constraints:**
  - `integraciones_estado_check` (CHECK): `CHECK (((estado)::text = ANY (ARRAY[('activa'::character varying)::text, ('pausada'::character varying)::text, ('error'::character varying)::text, ('pendiente_auth'::character varying)::text])))`
  - `integraciones_protocolo_sincronizacion_check` (CHECK): `CHECK (((protocolo_sincronizacion)::text = ANY (ARRAY[('api_rest_pide'::character varying)::text, ('batch_sftp'::character varying)::text, ('oficio_manual'::character varying)::text])))`
  - `integraciones_tipo_sync_check` (CHECK): `CHECK (((tipo_sync)::text = ANY (ARRAY[('push'::character varying)::text, ('pull'::character varying)::text, ('dual'::character varying)::text])))`
  - `integraciones_tipo_fuente_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_fuente_id) REFERENCES core.cat_tipos_fuente_integracion(id)`
  - `integraciones_entidad_origen_id_not_null` (n): `NOT NULL entidad_origen_id`
  - `integraciones_entidad_origen_tipo_not_null` (n): `NOT NULL entidad_origen_tipo`
  - `integraciones_estado_not_null` (n): `NOT NULL estado`
  - `integraciones_id_not_null` (n): `NOT NULL id`
  - `integraciones_sistema_destino_not_null` (n): `NOT NULL sistema_destino`
  - `integraciones_sistema_origen_not_null` (n): `NOT NULL sistema_origen`
  - `integraciones_tipo_sync_not_null` (n): `NOT NULL tipo_sync`
  - `integraciones_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `integraciones_sistema_destino_entidad_origen_tipo_entidad_o_key` (UNIQUE): `UNIQUE (sistema_destino, entidad_origen_tipo, entidad_origen_id)`

### `core.local_responsables` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `local_id` (uuid NOT NULL), `nombre` (character varying), `correo` (character varying), `telefono` (character varying), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `local_responsables_local_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (local_id) REFERENCES core.locales(id) ON DELETE CASCADE`
  - `local_responsables_created_at_not_null` (n): `NOT NULL created_at`
  - `local_responsables_id_not_null` (n): `NOT NULL id`
  - `local_responsables_local_id_not_null` (n): `NOT NULL local_id`
  - `local_responsables_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.locales` (31 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL), `distrito_id` (integer), `direccion` (character varying), `ubicacion_ref` (character varying), `foto_url` (character varying), `aforo` (integer), `ingresos` (character varying), `tiene_proyector` (boolean), `tiene_equipos_computo` (boolean), `tiene_audio_micro` (boolean), `contacto_nombre` (character varying), `contacto_celular` (character varying), `contacto_email` (character varying), `recomendacion` (text), `activo` (boolean NOT NULL)
- **Constraints:**
  - `locales_distrito_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (distrito_id) REFERENCES core.distritos(id)`
  - `locales_activo_not_null` (n): `NOT NULL activo`
  - `locales_codigo_not_null` (n): `NOT NULL codigo`
  - `locales_id_not_null` (n): `NOT NULL id`
  - `locales_nombre_not_null` (n): `NOT NULL nombre`
  - `locales_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `locales_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.log_accesos` (857 filas)
- **Columnas:** `id` (bigint NOT NULL), `fecha` (timestamp with time zone NOT NULL), `dni` (character varying), `nombre` (character varying), `rol_declarado` (character varying), `resultado` (character varying NOT NULL), `usuario_id` (uuid), `origen` (character varying NOT NULL), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `log_accesos_resultado_check` (CHECK): `CHECK (((resultado)::text = ANY (ARRAY[('OK'::character varying)::text, ('FALLIDO'::character varying)::text])))`
  - `log_accesos_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `log_accesos_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `log_accesos_fecha_not_null` (n): `NOT NULL fecha`
  - `log_accesos_id_not_null` (n): `NOT NULL id`
  - `log_accesos_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `log_accesos_origen_not_null` (n): `NOT NULL origen`
  - `log_accesos_resultado_not_null` (n): `NOT NULL resultado`
  - `log_accesos_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.mapa_matriz_excel` (34 filas)
- **Columnas:** `id` (smallint NOT NULL), `fuente` (character varying NOT NULL), `codigo_excel` (character varying), `bloque_fila` (integer NOT NULL), `caso_id` (uuid NOT NULL), `confianza` (character varying NOT NULL), `nota` (text), `creado_en` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `chk_mapa_matriz_excel_confianza` (CHECK): `CHECK (((confianza)::text = ANY ((ARRAY['alta'::character varying, 'media'::character varying, 'baja'::character varying])::text[])))`
  - `mapa_matriz_excel_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `mapa_matriz_excel_bloque_fila_not_null` (n): `NOT NULL bloque_fila`
  - `mapa_matriz_excel_caso_id_not_null` (n): `NOT NULL caso_id`
  - `mapa_matriz_excel_confianza_not_null` (n): `NOT NULL confianza`
  - `mapa_matriz_excel_creado_en_not_null` (n): `NOT NULL creado_en`
  - `mapa_matriz_excel_fuente_not_null` (n): `NOT NULL fuente`
  - `mapa_matriz_excel_id_not_null` (n): `NOT NULL id`
  - `mapa_matriz_excel_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `uq_mapa_matriz_excel_fuente_bloque` (UNIQUE): `UNIQUE (fuente, bloque_fila)`

### `core.medios` (142 filas)
- **Columnas:** `id` (uuid NOT NULL), `entidad_tipo` (character varying NOT NULL), `entidad_id` (text NOT NULL), `rol` (character varying NOT NULL), `titulo` (character varying), `descripcion` (text), `url` (text NOT NULL), `mime` (character varying NOT NULL), `ancho` (integer), `alto` (integer), `bytes` (bigint), `orden` (smallint NOT NULL), `es_principal` (boolean NOT NULL), `alt` (character varying), `credito` (character varying), `fuente` (character varying NOT NULL), `consentimiento_fecha` (date), `base_legal` (character varying), `nivel_clasificacion` (smallint NOT NULL), `anulado_en` (timestamp with time zone), `motivo_anulacion` (text), `anulado_por` (uuid), `anulacion_id` (uuid), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid), `contenido` (bytea), `content_type` (text), `hash` (text), `cargado_en` (timestamp with time zone)
- **Constraints:**
  - `chk_medios_entidad_tipo` (CHECK): `CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = ANY ((ARRAY['actor'::character varying, 'local'::character varying, 'organizacion'::character varying])::text[]))))`
  - `medios_alto_check` (CHECK): `CHECK (((alto IS NULL) OR (alto > 0)))`
  - `medios_ancho_check` (CHECK): `CHECK (((ancho IS NULL) OR (ancho > 0)))`
  - `medios_bytes_check` (CHECK): `CHECK (((bytes IS NULL) OR (bytes >= 0)))`
  - `medios_entidad_tipo_check` (CHECK): `CHECK (((entidad_tipo)::text = ANY ((ARRAY['actor'::character varying, 'organizacion'::character varying, 'local'::character varying, 'caso'::character varying, 'documento'::character varying, 'reunion'::character varying])::text[])))`
  - `medios_fuente_check` (CHECK): `CHECK (((fuente)::text = ANY ((ARRAY['MANUAL'::character varying, 'CARGA'::character varying, 'WORKFLOW'::character varying, 'AVISA_HISTORICO'::character varying, 'WHATSAPP'::character varying, 'KAG'::character varying])::text[])))`
  - `medios_rol_check` (CHECK): `CHECK (((rol)::text = ANY ((ARRAY['principal'::character varying, 'galeria'::character varying, 'adjunto'::character varying, 'evidencia'::character varying])::text[])))`
  - `medios_anulado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id)`
  - `medios_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `medios_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `medios_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `medios_created_at_not_null` (n): `NOT NULL created_at`
  - `medios_entidad_id_not_null` (n): `NOT NULL entidad_id`
  - `medios_entidad_tipo_not_null` (n): `NOT NULL entidad_tipo`
  - `medios_es_principal_not_null` (n): `NOT NULL es_principal`
  - `medios_fuente_not_null` (n): `NOT NULL fuente`
  - `medios_id_not_null` (n): `NOT NULL id`
  - `medios_mime_not_null` (n): `NOT NULL mime`
  - `medios_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `medios_orden_not_null` (n): `NOT NULL orden`
  - `medios_rol_not_null` (n): `NOT NULL rol`
  - `medios_updated_at_not_null` (n): `NOT NULL updated_at`
  - `medios_url_not_null` (n): `NOT NULL url`
  - `medios_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.mesa_ficha` (21 filas)
- **Columnas:** `caso_id` (uuid NOT NULL), `mesa_id` (uuid NOT NULL), `tipo_espacio_id` (smallint), `linea_oaipcs` (character varying), `tipo_instrumento` (character varying), `base_legal` (character varying), `fecha_norma` (date), `prorrogas_modificatorias` (text), `fecha_instalacion` (date), `naturaleza` (character varying), `fecha_fin_vigencia` (date), `estado_vigencia` (character varying), `objetivo` (text), `rol_produce` (character varying), `ambito_departamento` (text), `doc_designacion` (text), `link_evidencia` (character varying), `sectorista_usuario_id` (uuid), `tiene_norma` (boolean), `origen_dato` (character varying NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid)
- **Constraints:**
  - `chk_mesa_ficha_naturaleza` (CHECK): `CHECK (((naturaleza IS NULL) OR ((naturaleza)::text = ANY ((ARRAY['Permanente'::character varying, 'Temporal'::character varying, 'No definida'::character varying])::text[]))))`
  - `chk_mesa_ficha_origen_dato` (CHECK): `CHECK (((origen_dato)::text = ANY ((ARRAY['MANUAL'::character varying, 'KAG'::character varying, 'WORKFLOW'::character varying, 'AVISA_HISTORICO'::character varying, 'WHATSAPP'::character varying])::text[])))`
  - `chk_mesa_ficha_vigencia` (CHECK): `CHECK (((fecha_fin_vigencia IS NULL) OR (fecha_instalacion IS NULL) OR (fecha_fin_vigencia >= fecha_instalacion)))`
  - `mesa_ficha_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `mesa_ficha_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `mesa_ficha_mesa_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (mesa_id) REFERENCES core.mesas_dialogo(id) ON DELETE CASCADE`
  - `mesa_ficha_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `mesa_ficha_sectorista_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (sectorista_usuario_id) REFERENCES core.usuarios(id)`
  - `mesa_ficha_tipo_espacio_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_espacio_id) REFERENCES core.cat_tipos_espacio_dialogo(id)`
  - `mesa_ficha_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `mesa_ficha_caso_id_not_null` (n): `NOT NULL caso_id`
  - `mesa_ficha_created_at_not_null` (n): `NOT NULL created_at`
  - `mesa_ficha_mesa_id_not_null` (n): `NOT NULL mesa_id`
  - `mesa_ficha_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `mesa_ficha_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `mesa_ficha_updated_at_not_null` (n): `NOT NULL updated_at`
  - `mesa_ficha_pkey` (PRIMARY_KEY): `PRIMARY KEY (caso_id)`
  - `ux_mesa_ficha_mesa` (UNIQUE): `UNIQUE (mesa_id)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.mesa_ficha FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.mesa_miembros` (62 filas)
- **Columnas:** `id` (uuid NOT NULL), `mesa_id` (uuid NOT NULL), `rol` (character varying NOT NULL), `actor_uid` (uuid), `nombre_texto` (character varying), `doc_designacion` (character varying), `valid_from` (date), `valid_to` (date)
- **Constraints:**
  - `mesa_miembros_check` (CHECK): `CHECK (((actor_uid IS NOT NULL) OR (nombre_texto IS NOT NULL)))`
  - `mesa_miembros_rol_check` (CHECK): `CHECK (((rol)::text = ANY (ARRAY[('Presidente'::character varying)::text, ('Secretario_tecnico'::character varying)::text, ('Titular'::character varying)::text, ('Alterno'::character varying)::text, ('Integrante'::character varying)::text, ('Invitado'::character varying)::text])))`
  - `mesa_miembros_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid)`
  - `mesa_miembros_mesa_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (mesa_id) REFERENCES core.mesas_dialogo(id) ON DELETE CASCADE`
  - `mesa_miembros_id_not_null` (n): `NOT NULL id`
  - `mesa_miembros_mesa_id_not_null` (n): `NOT NULL mesa_id`
  - `mesa_miembros_rol_not_null` (n): `NOT NULL rol`
  - `mesa_miembros_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.mesas_dialogo` (21 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo` (character varying NOT NULL), `tipo_espacio_id` (smallint), `linea_oaipcs` (character varying), `titulo` (character varying NOT NULL), `tipo_instrumento` (character varying), `base_legal` (character varying), `fecha_norma` (date), `prorrogas_modificatorias` (text), `fecha_instalacion` (date), `naturaleza` (character varying), `fecha_fin_vigencia` (date), `estado_vigencia` (character varying), `objetivo` (text), `rol_produce` (character varying), `ambito_departamento` (text), `doc_designacion` (text), `link_evidencia` (character varying), `sectorista_usuario_id` (uuid), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `origen_dato` (character varying NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `tiene_norma` (boolean), `caso_id` (uuid), `es_nacional` (boolean NOT NULL)
- **Constraints:**
  - `mesas_dialogo_naturaleza_check` (CHECK): `CHECK (((naturaleza)::text = ANY (ARRAY[('Permanente'::character varying)::text, ('Temporal'::character varying)::text, ('No definida'::character varying)::text])))`
  - `mesas_dialogo_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('KAG'::character varying)::text, ('WORKFLOW'::character varying)::text, ('AVISA_HISTORICO'::character varying)::text, ('WHATSAPP'::character varying)::text])))`
  - `mesas_dialogo_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE SET NULL`
  - `mesas_dialogo_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `mesas_dialogo_sectorista_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (sectorista_usuario_id) REFERENCES core.usuarios(id)`
  - `mesas_dialogo_tipo_espacio_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_espacio_id) REFERENCES core.cat_tipos_espacio_dialogo(id)`
  - `mesas_dialogo_codigo_not_null` (n): `NOT NULL codigo`
  - `mesas_dialogo_created_at_not_null` (n): `NOT NULL created_at`
  - `mesas_dialogo_es_nacional_not_null` (n): `NOT NULL es_nacional`
  - `mesas_dialogo_id_not_null` (n): `NOT NULL id`
  - `mesas_dialogo_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `mesas_dialogo_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `mesas_dialogo_titulo_not_null` (n): `NOT NULL titulo`
  - `mesas_dialogo_updated_at_not_null` (n): `NOT NULL updated_at`
  - `mesas_dialogo_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `mesas_dialogo_codigo_key` (UNIQUE): `UNIQUE (codigo)`
- **Triggers:**
  - `trg_mesa_nacional`: `CREATE TRIGGER trg_mesa_nacional BEFORE INSERT OR UPDATE ON core.mesas_dialogo FOR EACH ROW EXECUTE FUNCTION core.trg_mesa_nacional()`
  - `trg_mesa_nacional_caso`: `CREATE TRIGGER trg_mesa_nacional_caso AFTER INSERT OR UPDATE ON core.mesas_dialogo FOR EACH ROW EXECUTE FUNCTION core.trg_mesa_nacional_caso()`

### `core.migracion_conflicto` (498 filas)
- **Columnas:** `id` (bigint NOT NULL), `fase` (smallint NOT NULL), `categoria` (character varying NOT NULL), `hoja_legado` (character varying), `fila_legado` (integer), `codigo_legado` (character varying), `detalle` (jsonb NOT NULL), `resuelto` (boolean NOT NULL), `resuelto_por` (uuid), `resuelto_at` (timestamp with time zone), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `migracion_conflicto_categoria_chk` (CHECK): `CHECK (((categoria)::text = ANY (ARRAY[('DNI_DUPLICADO'::character varying)::text, ('PERSONA_HOMONIMA'::character varying)::text, ('MEMBRESIA_SIN_MATCH'::character varying)::text, ('ORGANIZACION_SIN_ACTOR'::character varying)::text, ('CASO_CODIGO_SERIE_ANTERIOR'::character varying)::text, ('ALERTA_INEXISTENTE'::character varying)::text, ('ESPECIE_NOMBRE_CIENTIFICO_DIVERGENTE'::character varying)::text, ('HITO_SIN_COMPROMISO'::character varying)::text, ('PARTICIPANTE_SIN_CAPACITACION'::character varying)::text, ('TERRITORIO_NO_RESUELTO'::character varying)::text])))`
  - `migracion_conflicto_resuelto_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (resuelto_por) REFERENCES core.usuarios(id)`
  - `migracion_conflicto_categoria_not_null` (n): `NOT NULL categoria`
  - `migracion_conflicto_created_at_not_null` (n): `NOT NULL created_at`
  - `migracion_conflicto_detalle_not_null` (n): `NOT NULL detalle`
  - `migracion_conflicto_fase_not_null` (n): `NOT NULL fase`
  - `migracion_conflicto_id_not_null` (n): `NOT NULL id`
  - `migracion_conflicto_resuelto_not_null` (n): `NOT NULL resuelto`
  - `migracion_conflicto_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.migracion_log` (55 filas)
- **Columnas:** `clave` (text NOT NULL), `aplicada_en` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `migracion_log_aplicada_en_not_null` (n): `NOT NULL aplicada_en`
  - `migracion_log_clave_not_null` (n): `NOT NULL clave`
  - `migracion_log_pkey` (PRIMARY_KEY): `PRIMARY KEY (clave)`

### `core.normativas` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo` (character varying), `titulo` (character varying NOT NULL), `tipo_norma` (character varying NOT NULL), `ambito` (character varying NOT NULL), `entidad_emisora` (character varying), `fecha_publicacion` (date), `url` (character varying), `resumen` (text), `origen_dato` (character varying NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `anulado_en` (timestamp with time zone), `motivo_anulacion` (text), `anulado_por` (uuid), `anulacion_id` (uuid), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid)
- **Constraints:**
  - `normativas_ambito_check` (CHECK): `CHECK (((ambito)::text = ANY ((ARRAY['nacional'::character varying, 'regional'::character varying, 'local'::character varying, 'sectorial'::character varying])::text[])))`
  - `normativas_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY ((ARRAY['MANUAL'::character varying, 'KAG'::character varying, 'WORKFLOW'::character varying, 'AVISA_HISTORICO'::character varying, 'WHATSAPP'::character varying])::text[])))`
  - `normativas_tipo_norma_check` (CHECK): `CHECK (((tipo_norma)::text = ANY ((ARRAY['Ley'::character varying, 'Ley Orgánica'::character varying, 'Decreto Supremo'::character varying, 'Decreto Legislativo'::character varying, 'Decreto de Urgencia'::character varying, 'Resolución Ministerial'::character varying, 'Resolución Directoral'::character varying, 'Resolución Jefatural'::character varying, 'Ordenanza'::character varying, 'Acuerdo'::character varying, 'Directiva'::character varying, 'Convenio'::character varying, 'Otra'::character varying])::text[])))`
  - `normativas_anulado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id)`
  - `normativas_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `normativas_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `normativas_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `normativas_ambito_not_null` (n): `NOT NULL ambito`
  - `normativas_created_at_not_null` (n): `NOT NULL created_at`
  - `normativas_id_not_null` (n): `NOT NULL id`
  - `normativas_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `normativas_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `normativas_tipo_norma_not_null` (n): `NOT NULL tipo_norma`
  - `normativas_titulo_not_null` (n): `NOT NULL titulo`
  - `normativas_updated_at_not_null` (n): `NOT NULL updated_at`
  - `normativas_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `normativas_codigo_key` (UNIQUE): `UNIQUE (codigo)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.normativas FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.notificaciones` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `usuario_id` (uuid NOT NULL), `tipo` (character varying NOT NULL), `entidad_tipo` (character varying), `entidad_id` (uuid), `vence_en` (timestamp with time zone), `estado` (character varying NOT NULL), `created_at` (timestamp with time zone NOT NULL), `leido_en` (timestamp with time zone)
- **Constraints:**
  - `chk_notificaciones_entidad_tipo` (CHECK): `CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = ANY ((ARRAY['actor'::character varying, 'alerta'::character varying, 'caso'::character varying, 'documento'::character varying, 'local'::character varying, 'organizacion'::character varying])::text[]))))`
  - `notificaciones_estado_check` (CHECK): `CHECK (((estado)::text = ANY (ARRAY[('pendiente'::character varying)::text, ('enviada'::character varying)::text, ('leida'::character varying)::text])))`
  - `notificaciones_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `notificaciones_created_at_not_null` (n): `NOT NULL created_at`
  - `notificaciones_estado_not_null` (n): `NOT NULL estado`
  - `notificaciones_id_not_null` (n): `NOT NULL id`
  - `notificaciones_tipo_not_null` (n): `NOT NULL tipo`
  - `notificaciones_usuario_id_not_null` (n): `NOT NULL usuario_id`
  - `notificaciones_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.organizaciones` (340 filas)
- **Columnas:** `actor_uid` (uuid NOT NULL), `ruc` (character), `razon_social` (character varying), `representante_uid` (uuid), `numero_integrantes` (integer), `expediente_ospa` (character varying), `estado_ospa` (character varying), `vigencia_desde` (date), `vigencia_hasta` (date), `fuente_sync` (character varying), `ultima_sync` (timestamp with time zone), `direccion` (character varying), `fecha_constitucion` (date), `tipo_organizacion_id` (smallint), `inscripcion_sunarp` (character varying), `n_embarcaciones` (integer), `n_armadores` (integer), `foto_url` (character varying), `perfil` (text), `abreviatura` (character varying), `facebook_url` (character varying), `region_id` (smallint)
- **Constraints:**
  - `organizaciones_check` (CHECK): `CHECK (((vigencia_hasta IS NULL) OR (vigencia_desde IS NULL) OR (vigencia_hasta >= vigencia_desde)))`
  - `organizaciones_numero_integrantes_check` (CHECK): `CHECK ((numero_integrantes >= 0))`
  - `organizaciones_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid) ON DELETE CASCADE`
  - `organizaciones_region_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (region_id) REFERENCES core.regiones(id)`
  - `organizaciones_representante_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (representante_uid) REFERENCES core.actores(actor_uid)`
  - `organizaciones_tipo_organizacion_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_organizacion_id) REFERENCES core.cat_tipos_organizacion(id)`
  - `organizaciones_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `organizaciones_pkey` (PRIMARY_KEY): `PRIMARY KEY (actor_uid)`
  - `organizaciones_ruc_key` (UNIQUE): `UNIQUE (ruc)`

### `core.otros_documentos` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo` (character varying), `titulo` (character varying NOT NULL), `tipo` (character varying), `fecha` (date), `entidad` (character varying), `url` (character varying), `resumen` (text), `origen_dato` (character varying NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `anulado_en` (timestamp with time zone), `motivo_anulacion` (text), `anulado_por` (uuid), `anulacion_id` (uuid), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid)
- **Constraints:**
  - `otros_documentos_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY ((ARRAY['MANUAL'::character varying, 'KAG'::character varying, 'WORKFLOW'::character varying, 'AVISA_HISTORICO'::character varying, 'WHATSAPP'::character varying])::text[])))`
  - `otros_documentos_anulado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id)`
  - `otros_documentos_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `otros_documentos_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `otros_documentos_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `otros_documentos_created_at_not_null` (n): `NOT NULL created_at`
  - `otros_documentos_id_not_null` (n): `NOT NULL id`
  - `otros_documentos_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `otros_documentos_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `otros_documentos_titulo_not_null` (n): `NOT NULL titulo`
  - `otros_documentos_updated_at_not_null` (n): `NOT NULL updated_at`
  - `otros_documentos_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `otros_documentos_codigo_key` (UNIQUE): `UNIQUE (codigo)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.otros_documentos FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.outbox_integracion` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `integracion_id` (uuid NOT NULL), `payload_local` (jsonb NOT NULL), `payload_transformado` (jsonb), `estado_id` (smallint NOT NULL), `intentos` (integer NOT NULL), `ultimo_error` (text), `proximo_intento_en` (timestamp with time zone), `aprobado_por` (uuid), `aprobado_en` (timestamp with time zone), `ticket_externo` (character varying), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `outbox_integracion_aprobado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (aprobado_por) REFERENCES core.usuarios(id)`
  - `outbox_integracion_estado_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (estado_id) REFERENCES core.cat_estados_integracion(id)`
  - `outbox_integracion_integracion_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (integracion_id) REFERENCES core.integraciones(id)`
  - `outbox_integracion_created_at_not_null` (n): `NOT NULL created_at`
  - `outbox_integracion_estado_id_not_null` (n): `NOT NULL estado_id`
  - `outbox_integracion_id_not_null` (n): `NOT NULL id`
  - `outbox_integracion_integracion_id_not_null` (n): `NOT NULL integracion_id`
  - `outbox_integracion_intentos_not_null` (n): `NOT NULL intentos`
  - `outbox_integracion_payload_local_not_null` (n): `NOT NULL payload_local`
  - `outbox_integracion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
- **Triggers:**
  - `trg_outbox_aprobacion`: `CREATE TRIGGER trg_outbox_aprobacion BEFORE INSERT OR UPDATE ON core.outbox_integracion FOR EACH ROW EXECUTE FUNCTION core.chk_outbox_aprobacion()`

### `core.output_contracts` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `query_id` (uuid NOT NULL), `usuario_id` (uuid NOT NULL), `formato` (character varying NOT NULL), `caso_id` (uuid), `response_json` (jsonb), `response_uri` (character varying), `snapshot_id` (uuid), `nivel_clasificacion` (smallint NOT NULL), `created_at` (timestamp with time zone NOT NULL), `policy_snapshot_id` (uuid), `chat_commit_id` (uuid)
- **Constraints:**
  - `output_contracts_formato_check` (CHECK): `CHECK (((formato)::text = ANY (ARRAY[('office'::character varying)::text, ('minister'::character varying)::text])))`
  - `output_contracts_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `output_contracts_chat_commit_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (chat_commit_id) REFERENCES chat.commit(id)`
  - `output_contracts_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `output_contracts_policy_snapshot_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (policy_snapshot_id) REFERENCES policy.snapshot(id)`
  - `output_contracts_snapshot_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (snapshot_id) REFERENCES ctx.snapshot(id)`
  - `output_contracts_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `output_contracts_created_at_not_null` (n): `NOT NULL created_at`
  - `output_contracts_formato_not_null` (n): `NOT NULL formato`
  - `output_contracts_id_not_null` (n): `NOT NULL id`
  - `output_contracts_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `output_contracts_query_id_not_null` (n): `NOT NULL query_id`
  - `output_contracts_usuario_id_not_null` (n): `NOT NULL usuario_id`
  - `output_contracts_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.permiso_aprobacion` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `usuario_id` (uuid NOT NULL), `objeto` (character varying NOT NULL), `vigente_desde` (date NOT NULL), `vigente_hasta` (date), `otorgado_por` (uuid)
- **Constraints:**
  - `permiso_aprobacion_check` (CHECK): `CHECK (((vigente_hasta IS NULL) OR (vigente_hasta >= vigente_desde)))`
  - `permiso_aprobacion_otorgado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (otorgado_por) REFERENCES core.usuarios(id)`
  - `permiso_aprobacion_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `permiso_aprobacion_id_not_null` (n): `NOT NULL id`
  - `permiso_aprobacion_objeto_not_null` (n): `NOT NULL objeto`
  - `permiso_aprobacion_usuario_id_not_null` (n): `NOT NULL usuario_id`
  - `permiso_aprobacion_vigente_desde_not_null` (n): `NOT NULL vigente_desde`
  - `permiso_aprobacion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.plan_acciones` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `plan_id` (uuid NOT NULL), `descripcion` (text NOT NULL), `responsable_uid` (uuid), `responsable_texto` (character varying), `plazo_codigo` (character varying), `plazo_limite` (timestamp with time zone), `criterio_contencion` (text), `estado` (character varying NOT NULL)
- **Constraints:**
  - `plan_acciones_estado_check` (CHECK): `CHECK (((estado)::text = ANY (ARRAY[('Pendiente'::character varying)::text, ('En_curso'::character varying)::text, ('Cumplida'::character varying)::text, ('Descartada'::character varying)::text])))`
  - `plan_acciones_plazo_codigo_check` (CHECK): `CHECK (((plazo_codigo)::text = ANY (ARRAY[('Inmediato'::character varying)::text, ('Hoy'::character varying)::text, ('48h'::character varying)::text])))`
  - `plan_acciones_plan_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (plan_id) REFERENCES core.planes_accion(documento_id) ON DELETE CASCADE`
  - `plan_acciones_responsable_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (responsable_uid) REFERENCES core.actores(actor_uid)`
  - `plan_acciones_descripcion_not_null` (n): `NOT NULL descripcion`
  - `plan_acciones_estado_not_null` (n): `NOT NULL estado`
  - `plan_acciones_id_not_null` (n): `NOT NULL id`
  - `plan_acciones_plan_id_not_null` (n): `NOT NULL plan_id`
  - `plan_acciones_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.planes_accion` (0 filas)
- **Columnas:** `documento_id` (uuid NOT NULL), `monto_presupuestal` (numeric), `plazo_limite` (timestamp with time zone), `estado_aprobacion` (character varying NOT NULL)
- **Constraints:**
  - `planes_accion_estado_aprobacion_check` (CHECK): `CHECK (((estado_aprobacion)::text = ANY (ARRAY[('Borrador'::character varying)::text, ('En_revision'::character varying)::text, ('Aprobado'::character varying)::text, ('Rechazado'::character varying)::text])))`
  - `planes_accion_documento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (documento_id) REFERENCES core.documentos(id) ON DELETE CASCADE`
  - `planes_accion_documento_id_not_null` (n): `NOT NULL documento_id`
  - `planes_accion_estado_aprobacion_not_null` (n): `NOT NULL estado_aprobacion`
  - `planes_accion_pkey` (PRIMARY_KEY): `PRIMARY KEY (documento_id)`

### `core.privilegio_usuario` (1 filas)
- **Columnas:** `id` (uuid NOT NULL), `usuario_id` (uuid NOT NULL), `privilegio_id` (smallint NOT NULL), `motivo` (text NOT NULL), `otorgado_por_usuario_id` (uuid), `desde` (date NOT NULL), `hasta` (date), `activo` (boolean NOT NULL), `creado_en` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `ck_privilegio_motivo` (CHECK): `CHECK ((length(btrim(motivo)) >= 10))`
  - `ck_privilegio_vigencia` (CHECK): `CHECK (((hasta IS NULL) OR (hasta >= desde)))`
  - `privilegio_usuario_otorgado_por_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (otorgado_por_usuario_id) REFERENCES core.usuarios(id)`
  - `privilegio_usuario_privilegio_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (privilegio_id) REFERENCES core.cat_privilegio(id)`
  - `privilegio_usuario_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `privilegio_usuario_activo_not_null` (n): `NOT NULL activo`
  - `privilegio_usuario_creado_en_not_null` (n): `NOT NULL creado_en`
  - `privilegio_usuario_desde_not_null` (n): `NOT NULL desde`
  - `privilegio_usuario_id_not_null` (n): `NOT NULL id`
  - `privilegio_usuario_motivo_not_null` (n): `NOT NULL motivo`
  - `privilegio_usuario_privilegio_id_not_null` (n): `NOT NULL privilegio_id`
  - `privilegio_usuario_usuario_id_not_null` (n): `NOT NULL usuario_id`
  - `privilegio_usuario_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `uq_privilegio_usuario` (UNIQUE): `UNIQUE (usuario_id, privilegio_id, desde)`

### `core.proceso_instancia` (157 filas)
- **Columnas:** `id` (uuid NOT NULL), `tipo_origen` (character varying NOT NULL), `caso_id` (uuid), `codigo_caso_legado` (character varying), `alerta_id` (uuid), `codigo_reporte` (character varying), `flujo_definicion_id` (uuid), `estado_id` (uuid), `usuario_id` (uuid), `codigo_responsable_legado` (character varying), `ocurrido_en` (timestamp with time zone), `finalizado_en` (timestamp with time zone), `orden` (smallint NOT NULL), `nota` (text), `codigo_legado` (character varying NOT NULL), `fila_legado` (smallint NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `proceso_instancia_fechas_check` (CHECK): `CHECK (((finalizado_en IS NULL) OR (ocurrido_en IS NULL) OR (finalizado_en >= ocurrido_en)))`
  - `proceso_instancia_orden_check` (CHECK): `CHECK ((orden > 0))`
  - `proceso_instancia_origen_coherente_check` (CHECK): `CHECK (((((tipo_origen)::text = 'caso'::text) AND (codigo_reporte IS NULL) AND (alerta_id IS NULL)) OR (((tipo_origen)::text = 'reporte'::text) AND (caso_id IS NULL) AND (codigo_caso_legado IS NULL) AND (alerta_id IS NULL)) OR (((tipo_origen)::text = 'alerta'::text) AND (caso_id IS NULL) AND (codigo_caso_legado IS NULL) AND (codigo_reporte IS NULL) AND (alerta_id IS NOT NULL))))`
  - `proceso_instancia_tipo_origen_check` (CHECK): `CHECK (((tipo_origen)::text = ANY (ARRAY[('caso'::character varying)::text, ('reporte'::character varying)::text, ('alerta'::character varying)::text])))`
  - `proceso_instancia_alerta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alerta_id) REFERENCES core.alertas_tempranas(id) ON DELETE CASCADE`
  - `proceso_instancia_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `proceso_instancia_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `proceso_instancia_estado_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (estado_id) REFERENCES core.flujo_estado(id)`
  - `proceso_instancia_flujo_definicion_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (flujo_definicion_id) REFERENCES core.flujo_definicion(id)`
  - `proceso_instancia_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `proceso_instancia_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `proceso_instancia_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `proceso_instancia_codigo_legado_not_null` (n): `NOT NULL codigo_legado`
  - `proceso_instancia_created_at_not_null` (n): `NOT NULL created_at`
  - `proceso_instancia_fila_legado_not_null` (n): `NOT NULL fila_legado`
  - `proceso_instancia_id_not_null` (n): `NOT NULL id`
  - `proceso_instancia_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `proceso_instancia_orden_not_null` (n): `NOT NULL orden`
  - `proceso_instancia_tipo_origen_not_null` (n): `NOT NULL tipo_origen`
  - `proceso_instancia_updated_at_not_null` (n): `NOT NULL updated_at`
  - `proceso_instancia_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `proceso_instancia_origen_fila_key` (UNIQUE): `UNIQUE (tipo_origen, fila_legado)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.proceso_instancia FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.provincias` (196 filas)
- **Columnas:** `id` (integer NOT NULL), `region_id` (integer NOT NULL), `ubigeo` (character NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `provincias_ubigeo_check` (CHECK): `CHECK ((ubigeo ~ '^[0-9]{4}$'::text))`
  - `provincias_region_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (region_id) REFERENCES core.regiones(id)`
  - `provincias_id_not_null` (n): `NOT NULL id`
  - `provincias_nombre_not_null` (n): `NOT NULL nombre`
  - `provincias_region_id_not_null` (n): `NOT NULL region_id`
  - `provincias_ubigeo_not_null` (n): `NOT NULL ubigeo`
  - `provincias_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `provincias_region_id_nombre_key` (UNIQUE): `UNIQUE (region_id, nombre)`
  - `provincias_ubigeo_key` (UNIQUE): `UNIQUE (ubigeo)`

### `core.query_cache` (0 filas)
- **Columnas:** `clave_hash` (character NOT NULL), `clasificacion_max` (smallint NOT NULL), `respuesta` (jsonb NOT NULL), `creado` (timestamp with time zone NOT NULL), `expira` (timestamp with time zone NOT NULL), `policy_hash` (character NOT NULL)
- **Constraints:**
  - `query_cache_clasificacion_max_fkey` (FOREIGN_KEY): `FOREIGN KEY (clasificacion_max) REFERENCES core.cat_clasificacion(nivel)`
  - `query_cache_clasificacion_max_not_null` (n): `NOT NULL clasificacion_max`
  - `query_cache_clave_hash_not_null` (n): `NOT NULL clave_hash`
  - `query_cache_creado_not_null` (n): `NOT NULL creado`
  - `query_cache_expira_not_null` (n): `NOT NULL expira`
  - `query_cache_policy_hash_not_null` (n): `NOT NULL policy_hash`
  - `query_cache_respuesta_not_null` (n): `NOT NULL respuesta`
  - `query_cache_pkey` (PRIMARY_KEY): `PRIMARY KEY (clave_hash, clasificacion_max, policy_hash)`

### `core.regiones` (25 filas)
- **Columnas:** `id` (integer NOT NULL), `ubigeo` (character NOT NULL), `nombre` (character varying NOT NULL), `alcance_id` (smallint)
- **Constraints:**
  - `regiones_ubigeo_check` (CHECK): `CHECK ((ubigeo ~ '^[0-9]{2}$'::text))`
  - `regiones_alcance_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (alcance_id) REFERENCES core.cat_alcances_geograficos(id)`
  - `regiones_id_not_null` (n): `NOT NULL id`
  - `regiones_nombre_not_null` (n): `NOT NULL nombre`
  - `regiones_ubigeo_not_null` (n): `NOT NULL ubigeo`
  - `regiones_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `regiones_nombre_key` (UNIQUE): `UNIQUE (nombre)`
  - `regiones_ubigeo_key` (UNIQUE): `UNIQUE (ubigeo)`

### `core.reunion_participantes` (15 filas)
- **Columnas:** `reunion_id` (uuid NOT NULL), `actor_uid` (uuid NOT NULL), `institucion_uid` (uuid), `cargo` (character varying), `asistio` (boolean NOT NULL)
- **Constraints:**
  - `reunion_participantes_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid)`
  - `reunion_participantes_institucion_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (institucion_uid) REFERENCES core.actores(actor_uid)`
  - `reunion_participantes_reunion_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (reunion_id) REFERENCES core.reuniones_dialogo(id) ON DELETE CASCADE`
  - `reunion_participantes_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `reunion_participantes_asistio_not_null` (n): `NOT NULL asistio`
  - `reunion_participantes_reunion_id_not_null` (n): `NOT NULL reunion_id`
  - `reunion_participantes_pkey` (PRIMARY_KEY): `PRIMARY KEY (reunion_id, actor_uid)`

### `core.reuniones_dialogo` (36 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo_reunion` (character varying), `caso_id` (uuid), `convocante_unidad_id` (integer), `tipo_id` (smallint), `programada` (boolean NOT NULL), `titulo` (text), `fecha` (timestamp with time zone NOT NULL), `lugar` (character varying), `responsable_usuario_id` (uuid), `nota_publicacion_url` (character varying), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid), `origen_dato` (character varying NOT NULL), `confidence` (numeric), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `asistencia_registrada` (boolean), `acta_am` (boolean), `relatoria_registrada` (boolean), `publicacion_registrada` (boolean), `region_texto` (character varying), `codigo_legado` (character varying), `archivado_en` (timestamp with time zone), `archivado_por` (uuid), `motivo_archivo` (text)
- **Constraints:**
  - `reuniones_dialogo_confidence_check` (CHECK): `CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))`
  - `reuniones_dialogo_origen_dato_check` (CHECK): `CHECK (((origen_dato)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('KAG'::character varying)::text, ('WORKFLOW'::character varying)::text, ('AVISA_HISTORICO'::character varying)::text, ('WHATSAPP'::character varying)::text])))`
  - `fk_reuniones_dialogo_archivado_por` (FOREIGN_KEY): `FOREIGN KEY (archivado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `reuniones_dialogo_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `reuniones_dialogo_convocante_unidad_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (convocante_unidad_id) REFERENCES core.cat_unidades_organicas(id)`
  - `reuniones_dialogo_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `reuniones_dialogo_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `reuniones_dialogo_responsable_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (responsable_usuario_id) REFERENCES core.usuarios(id)`
  - `reuniones_dialogo_tipo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_id) REFERENCES core.cat_tipos_reunion(id)`
  - `reuniones_dialogo_updated_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id)`
  - `reuniones_dialogo_created_at_not_null` (n): `NOT NULL created_at`
  - `reuniones_dialogo_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `reuniones_dialogo_fecha_not_null` (n): `NOT NULL fecha`
  - `reuniones_dialogo_id_not_null` (n): `NOT NULL id`
  - `reuniones_dialogo_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `reuniones_dialogo_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `reuniones_dialogo_programada_not_null` (n): `NOT NULL programada`
  - `reuniones_dialogo_updated_at_not_null` (n): `NOT NULL updated_at`
  - `reuniones_dialogo_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `reuniones_dialogo_codigo_reunion_key` (UNIQUE): `UNIQUE (codigo_reunion)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.reuniones_dialogo FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.riesgo_social_ordinal` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `lugar_id` (uuid NOT NULL), `fecha` (date NOT NULL), `nivel` (character varying NOT NULL), `eventos_count` (integer NOT NULL), `convocatorias_count` (integer NOT NULL), `fuente` (character varying NOT NULL), `justificacion` (text), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `riesgo_social_ordinal_convocatorias_count_check` (CHECK): `CHECK ((convocatorias_count >= 0))`
  - `riesgo_social_ordinal_eventos_count_check` (CHECK): `CHECK ((eventos_count >= 0))`
  - `riesgo_social_ordinal_nivel_check` (CHECK): `CHECK (((nivel)::text = ANY (ARRAY[('verde'::character varying)::text, ('ambar'::character varying)::text, ('rojo'::character varying)::text])))`
  - `riesgo_social_ordinal_lugar_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (lugar_id) REFERENCES territorio.lugares(id)`
  - `riesgo_social_ordinal_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `riesgo_social_ordinal_convocatorias_count_not_null` (n): `NOT NULL convocatorias_count`
  - `riesgo_social_ordinal_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `riesgo_social_ordinal_eventos_count_not_null` (n): `NOT NULL eventos_count`
  - `riesgo_social_ordinal_fecha_not_null` (n): `NOT NULL fecha`
  - `riesgo_social_ordinal_fuente_not_null` (n): `NOT NULL fuente`
  - `riesgo_social_ordinal_id_not_null` (n): `NOT NULL id`
  - `riesgo_social_ordinal_lugar_id_not_null` (n): `NOT NULL lugar_id`
  - `riesgo_social_ordinal_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `riesgo_social_ordinal_nivel_not_null` (n): `NOT NULL nivel`
  - `riesgo_social_ordinal_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `riesgo_social_ordinal_lugar_id_fecha_fuente_key` (UNIQUE): `UNIQUE (lugar_id, fecha, fuente)`

### `core.roles` (10 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `max_clasificacion` (smallint NOT NULL), `puede_crear` (boolean NOT NULL), `puede_editar` (boolean NOT NULL), `puede_eliminar` (boolean NOT NULL)
- **Constraints:**
  - `ck_roles_capacidades` (CHECK): `CHECK (((NOT puede_eliminar) OR puede_editar))`
  - `roles_max_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (max_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `roles_codigo_not_null` (n): `NOT NULL codigo`
  - `roles_id_not_null` (n): `NOT NULL id`
  - `roles_max_clasificacion_not_null` (n): `NOT NULL max_clasificacion`
  - `roles_puede_crear_not_null` (n): `NOT NULL puede_crear`
  - `roles_puede_editar_not_null` (n): `NOT NULL puede_editar`
  - `roles_puede_eliminar_not_null` (n): `NOT NULL puede_eliminar`
  - `roles_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `roles_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `core.secuencia_codigo` (23 filas)
- **Columnas:** `ambito` (text NOT NULL), `ultimo` (bigint NOT NULL), `actualizado_en` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `secuencia_codigo_ultimo_check` (CHECK): `CHECK ((ultimo >= 0))`
  - `secuencia_codigo_actualizado_en_not_null` (n): `NOT NULL actualizado_en`
  - `secuencia_codigo_ambito_not_null` (n): `NOT NULL ambito`
  - `secuencia_codigo_ultimo_not_null` (n): `NOT NULL ultimo`
  - `secuencia_codigo_pkey` (PRIMARY_KEY): `PRIMARY KEY (ambito)`

### `core.sugerencia` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `codigo` (character varying NOT NULL), `entidad_tipo` (character varying NOT NULL), `caso_id` (uuid), `region_id` (integer), `provincia_id` (integer), `distrito_id` (integer), `territorio_texto` (character varying), `tipo_id` (smallint NOT NULL), `titulo` (character varying NOT NULL), `detalle` (text), `destinatario` (character varying), `unidad_responsable_id` (integer), `prioridad_id` (smallint NOT NULL), `estado_id` (smallint NOT NULL), `responsable_usuario_id` (uuid), `responsable_texto` (character varying), `sustento` (text), `sustento_uri` (character varying), `origen` (character varying NOT NULL), `confianza` (numeric), `decision_nota` (text), `motivo_rechazo` (text), `decidido_por` (uuid), `decidido_en` (timestamp with time zone), `vence_en` (date), `nivel_clasificacion` (smallint NOT NULL), `anulado_en` (timestamp with time zone), `anulado_por` (uuid), `motivo_anulacion` (text), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid)
- **Constraints:**
  - `chk_sugerencia_entidad` (CHECK): `CHECK (((((entidad_tipo)::text = 'caso'::text) AND (caso_id IS NOT NULL)) OR (((entidad_tipo)::text = 'territorio'::text) AND ((region_id IS NOT NULL) OR (provincia_id IS NOT NULL) OR (distrito_id IS NOT NULL) OR (territorio_texto IS NOT NULL)))))`
  - `sugerencia_confianza_check` (CHECK): `CHECK (((confianza IS NULL) OR ((confianza >= (0)::numeric) AND (confianza <= (100)::numeric))))`
  - `sugerencia_entidad_tipo_check` (CHECK): `CHECK (((entidad_tipo)::text = ANY ((ARRAY['caso'::character varying, 'territorio'::character varying])::text[])))`
  - `sugerencia_origen_check` (CHECK): `CHECK (((origen)::text = ANY ((ARRAY['persona'::character varying, 'agente'::character varying, 'mesa'::character varying, 'sistema'::character varying])::text[])))`
  - `fk_sugerencia_anulado_por` (FOREIGN_KEY): `FOREIGN KEY (anulado_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `fk_sugerencia_created_by` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `fk_sugerencia_decidido_por` (FOREIGN_KEY): `FOREIGN KEY (decidido_por) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `fk_sugerencia_responsable_usuario_id` (FOREIGN_KEY): `FOREIGN KEY (responsable_usuario_id) REFERENCES core.usuarios(id)`
  - `fk_sugerencia_updated_by` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `sugerencia_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `sugerencia_distrito_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (distrito_id) REFERENCES core.distritos(id)`
  - `sugerencia_estado_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (estado_id) REFERENCES core.cat_estados_sugerencia(id)`
  - `sugerencia_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `sugerencia_prioridad_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (prioridad_id) REFERENCES core.cat_prioridades_atencion(id)`
  - `sugerencia_provincia_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (provincia_id) REFERENCES core.provincias(id)`
  - `sugerencia_region_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (region_id) REFERENCES core.regiones(id)`
  - `sugerencia_tipo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_id) REFERENCES core.cat_tipos_sugerencia(id)`
  - `sugerencia_unidad_responsable_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (unidad_responsable_id) REFERENCES core.cat_unidades_organicas(id)`
  - `sugerencia_codigo_not_null` (n): `NOT NULL codigo`
  - `sugerencia_created_at_not_null` (n): `NOT NULL created_at`
  - `sugerencia_entidad_tipo_not_null` (n): `NOT NULL entidad_tipo`
  - `sugerencia_estado_id_not_null` (n): `NOT NULL estado_id`
  - `sugerencia_id_not_null` (n): `NOT NULL id`
  - `sugerencia_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `sugerencia_origen_not_null` (n): `NOT NULL origen`
  - `sugerencia_prioridad_id_not_null` (n): `NOT NULL prioridad_id`
  - `sugerencia_tipo_id_not_null` (n): `NOT NULL tipo_id`
  - `sugerencia_titulo_not_null` (n): `NOT NULL titulo`
  - `sugerencia_updated_at_not_null` (n): `NOT NULL updated_at`
  - `sugerencia_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `sugerencia_codigo_key` (UNIQUE): `UNIQUE (codigo)`
- **Triggers:**
  - `trg_audit`: `CREATE TRIGGER trg_audit BEFORE INSERT OR UPDATE ON core.sugerencia FOR EACH ROW EXECUTE FUNCTION core.set_audit()`

### `core.suscripcion_notificacion` (4 filas)
- **Columnas:** `id` (uuid NOT NULL), `unidad_id` (integer), `recibe_alerta` (boolean NOT NULL), `recibe_clima_social` (boolean NOT NULL), `recibe_reporte_rapido` (boolean NOT NULL), `canal_preferido` (character varying), `activo` (boolean NOT NULL), `codigo_legado` (character varying)
- **Constraints:**
  - `suscripcion_notificacion_unidad_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (unidad_id) REFERENCES core.cat_unidades_organicas(id)`
  - `suscripcion_notificacion_activo_not_null` (n): `NOT NULL activo`
  - `suscripcion_notificacion_id_not_null` (n): `NOT NULL id`
  - `suscripcion_notificacion_recibe_alerta_not_null` (n): `NOT NULL recibe_alerta`
  - `suscripcion_notificacion_recibe_clima_social_not_null` (n): `NOT NULL recibe_clima_social`
  - `suscripcion_notificacion_recibe_reporte_rapido_not_null` (n): `NOT NULL recibe_reporte_rapido`
  - `suscripcion_notificacion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `suscripcion_notificacion_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`

### `core.tablero_tarjeta` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `entidad_tipo` (character varying NOT NULL), `entidad_id` (uuid NOT NULL), `columna` (character varying NOT NULL), `asignacion_texto` (character varying), `responsable_usuario_id` (uuid), `responsable_texto` (character varying), `fecha_limite` (date), `pospuesto_hasta` (date), `motivo_posposicion` (text), `orden` (integer NOT NULL), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `updated_by` (uuid)
- **Constraints:**
  - `chk_tablero_tarjeta_entidad_tipo` (CHECK): `CHECK (((entidad_tipo IS NULL) OR ((entidad_tipo)::text = ANY ((ARRAY['actor'::character varying, 'alerta'::character varying, 'caso'::character varying, 'documento'::character varying, 'local'::character varying, 'organizacion'::character varying])::text[]))))`
  - `tablero_tarjeta_columna_check` (CHECK): `CHECK (((columna)::text = ANY ((ARRAY['backlog'::character varying, 'en_curso'::character varying, 'en_espera'::character varying, 'hecho'::character varying])::text[])))`
  - `tablero_tarjeta_entidad_tipo_check` (CHECK): `CHECK (((entidad_tipo)::text = ANY ((ARRAY['alerta'::character varying, 'compromiso'::character varying, 'demanda'::character varying, 'caso'::character varying])::text[])))`
  - `fk_tablero_tarjeta_created_by` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `fk_tablero_tarjeta_responsable_usuario_id` (FOREIGN_KEY): `FOREIGN KEY (responsable_usuario_id) REFERENCES core.usuarios(id)`
  - `fk_tablero_tarjeta_updated_by` (FOREIGN_KEY): `FOREIGN KEY (updated_by) REFERENCES core.usuarios(id) ON DELETE SET NULL`
  - `tablero_tarjeta_columna_not_null` (n): `NOT NULL columna`
  - `tablero_tarjeta_created_at_not_null` (n): `NOT NULL created_at`
  - `tablero_tarjeta_entidad_id_not_null` (n): `NOT NULL entidad_id`
  - `tablero_tarjeta_entidad_tipo_not_null` (n): `NOT NULL entidad_tipo`
  - `tablero_tarjeta_id_not_null` (n): `NOT NULL id`
  - `tablero_tarjeta_orden_not_null` (n): `NOT NULL orden`
  - `tablero_tarjeta_updated_at_not_null` (n): `NOT NULL updated_at`
  - `tablero_tarjeta_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `tablero_tarjeta_entidad_tipo_entidad_id_key` (UNIQUE): `UNIQUE (entidad_tipo, entidad_id)`

### `core.tablero_tarjeta_evento` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `tarjeta_id` (uuid NOT NULL), `tipo` (character varying NOT NULL), `valor_anterior` (jsonb), `valor_nuevo` (jsonb), `usuario_id` (uuid), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `fk_tablero_tarjeta_evento_usuario_id` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `tablero_tarjeta_evento_tarjeta_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tarjeta_id) REFERENCES core.tablero_tarjeta(id) ON DELETE CASCADE`
  - `tablero_tarjeta_evento_created_at_not_null` (n): `NOT NULL created_at`
  - `tablero_tarjeta_evento_id_not_null` (n): `NOT NULL id`
  - `tablero_tarjeta_evento_tarjeta_id_not_null` (n): `NOT NULL tarjeta_id`
  - `tablero_tarjeta_evento_tipo_not_null` (n): `NOT NULL tipo`
  - `tablero_tarjeta_evento_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `core.usuario_preferencia` (2 filas)
- **Columnas:** `usuario_id` (uuid NOT NULL), `clave` (character varying NOT NULL), `valor` (jsonb NOT NULL), `updated_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `usuario_preferencia_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id) ON DELETE CASCADE`
  - `usuario_preferencia_clave_not_null` (n): `NOT NULL clave`
  - `usuario_preferencia_updated_at_not_null` (n): `NOT NULL updated_at`
  - `usuario_preferencia_usuario_id_not_null` (n): `NOT NULL usuario_id`
  - `usuario_preferencia_valor_not_null` (n): `NOT NULL valor`
  - `usuario_preferencia_pkey` (PRIMARY_KEY): `PRIMARY KEY (usuario_id, clave)`

### `core.usuario_roles` (49 filas)
- **Columnas:** `usuario_id` (uuid NOT NULL), `rol_id` (smallint NOT NULL), `desde` (date NOT NULL), `hasta` (date)
- **Constraints:**
  - `usuario_roles_rol_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (rol_id) REFERENCES core.roles(id)`
  - `usuario_roles_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `usuario_roles_desde_not_null` (n): `NOT NULL desde`
  - `usuario_roles_rol_id_not_null` (n): `NOT NULL rol_id`
  - `usuario_roles_usuario_id_not_null` (n): `NOT NULL usuario_id`
  - `usuario_roles_pkey` (PRIMARY_KEY): `PRIMARY KEY (usuario_id, rol_id, desde)`

### `core.usuario_territorio` (35 filas)
- **Columnas:** `usuario_id` (uuid NOT NULL), `region_id` (integer NOT NULL)
- **Constraints:**
  - `usuario_territorio_region_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (region_id) REFERENCES core.regiones(id)`
  - `usuario_territorio_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id) ON DELETE CASCADE`
  - `usuario_territorio_region_id_not_null` (n): `NOT NULL region_id`
  - `usuario_territorio_usuario_id_not_null` (n): `NOT NULL usuario_id`
  - `usuario_territorio_pkey` (PRIMARY_KEY): `PRIMARY KEY (usuario_id, region_id)`

### `core.usuarios` (34 filas)
- **Columnas:** `id` (uuid NOT NULL), `sso_subject` (character varying), `nombre` (character varying NOT NULL), `email` (character varying), `unidad_id` (integer), `activo` (boolean NOT NULL), `created_at` (timestamp with time zone NOT NULL), `dni` (character varying), `telefono` (character varying), `cargo` (character varying), `foto_url` (character varying), `clave_hash` (text), `codigo_legado` (character varying)
- **Constraints:**
  - `usuarios_unidad_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (unidad_id) REFERENCES core.cat_unidades_organicas(id)`
  - `usuarios_activo_not_null` (n): `NOT NULL activo`
  - `usuarios_created_at_not_null` (n): `NOT NULL created_at`
  - `usuarios_id_not_null` (n): `NOT NULL id`
  - `usuarios_nombre_not_null` (n): `NOT NULL nombre`
  - `usuarios_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `usuarios_codigo_legado_key` (UNIQUE): `UNIQUE (codigo_legado)`
  - `usuarios_email_key` (UNIQUE): `UNIQUE (email)`
  - `usuarios_sso_subject_key` (UNIQUE): `UNIQUE (sso_subject)`

### `kag.actor_name_history` (1643 filas)
- **Columnas:** `id` (uuid NOT NULL), `actor_uid` (uuid NOT NULL), `nombre` (character varying NOT NULL), `valid_from` (date NOT NULL), `valid_to` (date), `fuente` (character varying), `confidence` (numeric)
- **Constraints:**
  - `actor_name_history_check` (CHECK): `CHECK (((valid_to IS NULL) OR (valid_to >= valid_from)))`
  - `actor_name_history_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid) ON DELETE CASCADE`
  - `actor_name_history_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `actor_name_history_id_not_null` (n): `NOT NULL id`
  - `actor_name_history_nombre_not_null` (n): `NOT NULL nombre`
  - `actor_name_history_valid_from_not_null` (n): `NOT NULL valid_from`
  - `actor_name_history_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
- **Triggers:**
  - `trg_nombre_cierra`: `CREATE TRIGGER trg_nombre_cierra BEFORE INSERT ON kag.actor_name_history FOR EACH ROW EXECUTE FUNCTION kag.nombre_cierra_previo()`
  - `trg_sync_nombre`: `CREATE TRIGGER trg_sync_nombre AFTER INSERT ON kag.actor_name_history FOR EACH ROW EXECUTE FUNCTION kag.sync_nombre_actual()`

### `kag.actor_profile` (0 filas)
- **Columnas:** `actor_uid` (uuid NOT NULL), `resumen` (text), `formas_trabajo` (text), `updated_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `actor_profile_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid) ON DELETE CASCADE`
  - `actor_profile_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `actor_profile_updated_at_not_null` (n): `NOT NULL updated_at`
  - `actor_profile_pkey` (PRIMARY_KEY): `PRIMARY KEY (actor_uid)`

### `kag.actor_profile_attribute` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `actor_uid` (uuid NOT NULL), `attribute_type` (character varying NOT NULL), `value` (text NOT NULL), `severity` (smallint), `valid_from` (timestamp with time zone NOT NULL), `valid_to` (timestamp with time zone), `recorded_at` (timestamp with time zone NOT NULL), `superseded_at` (timestamp with time zone), `supersedes_id` (uuid), `confidence` (numeric), `origen_dato` (character varying NOT NULL), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `actor_profile_attribute_attribute_type_check` (CHECK): `CHECK (((attribute_type)::text = ANY (ARRAY[('interes_declarado'::character varying)::text, ('interes_real'::character varying)::text, ('necesidad_basica'::character varying)::text, ('limitacion_legal'::character varying)::text, ('limitacion_presupuestal'::character varying)::text, ('limitacion_politica'::character varying)::text, ('limitacion_cultural'::character varying)::text, ('estrategia_historica'::character varying)::text, ('capacidad'::character varying)::text])))`
  - `actor_profile_attribute_check` (CHECK): `CHECK (((valid_to IS NULL) OR (valid_to > valid_from)))`
  - `actor_profile_attribute_confidence_check` (CHECK): `CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))`
  - `actor_profile_attribute_severity_check` (CHECK): `CHECK (((severity >= 1) AND (severity <= 5)))`
  - `actor_profile_attribute_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid) ON DELETE CASCADE`
  - `actor_profile_attribute_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `actor_profile_attribute_supersedes_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (supersedes_id) REFERENCES kag.actor_profile_attribute(id)`
  - `actor_profile_attribute_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `actor_profile_attribute_attribute_type_not_null` (n): `NOT NULL attribute_type`
  - `actor_profile_attribute_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `actor_profile_attribute_id_not_null` (n): `NOT NULL id`
  - `actor_profile_attribute_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `actor_profile_attribute_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `actor_profile_attribute_recorded_at_not_null` (n): `NOT NULL recorded_at`
  - `actor_profile_attribute_valid_from_not_null` (n): `NOT NULL valid_from`
  - `actor_profile_attribute_value_not_null` (n): `NOT NULL value`
  - `actor_profile_attribute_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.anomalia_contextual` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `caso_id` (uuid NOT NULL), `descripcion` (text NOT NULL), `origen` (character varying), `estado` (character varying NOT NULL), `explicacion` (text), `fecha` (date NOT NULL)
- **Constraints:**
  - `anomalia_contextual_check` (CHECK): `CHECK ((((estado)::text <> 'explicada'::text) OR (explicacion IS NOT NULL)))`
  - `anomalia_contextual_estado_check` (CHECK): `CHECK (((estado)::text = ANY (ARRAY[('marcada'::character varying)::text, ('explicada'::character varying)::text])))`
  - `anomalia_contextual_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `anomalia_contextual_caso_id_not_null` (n): `NOT NULL caso_id`
  - `anomalia_contextual_descripcion_not_null` (n): `NOT NULL descripcion`
  - `anomalia_contextual_estado_not_null` (n): `NOT NULL estado`
  - `anomalia_contextual_fecha_not_null` (n): `NOT NULL fecha`
  - `anomalia_contextual_id_not_null` (n): `NOT NULL id`
  - `anomalia_contextual_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.arista_evidencia` (0 filas)
- **Columnas:** `arista_id` (uuid NOT NULL), `fragmento_id` (uuid NOT NULL), `cita_textual` (text), `confidence` (numeric)
- **Constraints:**
  - `arista_evidencia_arista_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (arista_id) REFERENCES kag.aristas(id) ON DELETE CASCADE`
  - `arista_evidencia_fragmento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (fragmento_id) REFERENCES kag.documento_fragmento(id)`
  - `arista_evidencia_arista_id_not_null` (n): `NOT NULL arista_id`
  - `arista_evidencia_fragmento_id_not_null` (n): `NOT NULL fragmento_id`
  - `arista_evidencia_pkey` (PRIMARY_KEY): `PRIMARY KEY (arista_id, fragmento_id)`

### `kag.aristas` (765 filas)
- **Columnas:** `id` (uuid NOT NULL), `origen_id` (uuid NOT NULL), `destino_id` (uuid NOT NULL), `tipo_id` (smallint NOT NULL), `caso_id` (uuid), `intensidad` (smallint), `justificacion` (text), `valid_from` (timestamp with time zone NOT NULL), `valid_to` (timestamp with time zone), `recorded_at` (timestamp with time zone NOT NULL), `superseded_at` (timestamp with time zone), `supersedes_id` (uuid), `split_from_id` (uuid), `confidence` (numeric), `origen_dato` (character varying NOT NULL), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `aristas_check` (CHECK): `CHECK ((origen_id <> destino_id))`
  - `aristas_check1` (CHECK): `CHECK (((valid_to IS NULL) OR (valid_to > valid_from)))`
  - `aristas_confidence_check` (CHECK): `CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))`
  - `aristas_intensidad_check` (CHECK): `CHECK (((intensidad >= 1) AND (intensidad <= 5)))`
  - `aristas_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `aristas_destino_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (destino_id) REFERENCES kag.nodos(id)`
  - `aristas_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `aristas_origen_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (origen_id) REFERENCES kag.nodos(id)`
  - `aristas_split_from_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (split_from_id) REFERENCES kag.aristas(id)`
  - `aristas_supersedes_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (supersedes_id) REFERENCES kag.aristas(id)`
  - `aristas_tipo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (tipo_id) REFERENCES kag.cat_tipos_arista(id)`
  - `aristas_destino_id_not_null` (n): `NOT NULL destino_id`
  - `aristas_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `aristas_id_not_null` (n): `NOT NULL id`
  - `aristas_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `aristas_origen_dato_not_null` (n): `NOT NULL origen_dato`
  - `aristas_origen_id_not_null` (n): `NOT NULL origen_id`
  - `aristas_recorded_at_not_null` (n): `NOT NULL recorded_at`
  - `aristas_tipo_id_not_null` (n): `NOT NULL tipo_id`
  - `aristas_valid_from_not_null` (n): `NOT NULL valid_from`
  - `aristas_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.atributo_evidencia` (0 filas)
- **Columnas:** `atributo_id` (uuid NOT NULL), `fragmento_id` (uuid NOT NULL), `cita_textual` (text), `confidence` (numeric)
- **Constraints:**
  - `atributo_evidencia_atributo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (atributo_id) REFERENCES kag.actor_profile_attribute(id) ON DELETE CASCADE`
  - `atributo_evidencia_fragmento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (fragmento_id) REFERENCES kag.documento_fragmento(id)`
  - `atributo_evidencia_atributo_id_not_null` (n): `NOT NULL atributo_id`
  - `atributo_evidencia_fragmento_id_not_null` (n): `NOT NULL fragmento_id`
  - `atributo_evidencia_pkey` (PRIMARY_KEY): `PRIMARY KEY (atributo_id, fragmento_id)`

### `kag.cat_clases_arista` (6 filas)
- **Columnas:** `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `cat_clases_arista_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_clases_arista_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_clases_arista_pkey` (PRIMARY_KEY): `PRIMARY KEY (codigo)`

### `kag.cat_corpus` (6 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `cat_corpus_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_corpus_id_not_null` (n): `NOT NULL id`
  - `cat_corpus_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_corpus_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_corpus_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `kag.cat_tipos_arista` (20 filas)
- **Columnas:** `id` (smallint NOT NULL), `codigo` (character varying NOT NULL), `clase` (character varying NOT NULL), `dirigida` (boolean NOT NULL), `origen_tipo` (character varying), `destino_tipo` (character varying)
- **Constraints:**
  - `cat_tipos_arista_clase_fk` (FOREIGN_KEY): `FOREIGN KEY (clase) REFERENCES kag.cat_clases_arista(codigo)`
  - `cat_tipos_arista_clase_not_null` (n): `NOT NULL clase`
  - `cat_tipos_arista_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_tipos_arista_dirigida_not_null` (n): `NOT NULL dirigida`
  - `cat_tipos_arista_id_not_null` (n): `NOT NULL id`
  - `cat_tipos_arista_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `cat_tipos_arista_codigo_key` (UNIQUE): `UNIQUE (codigo)`

### `kag.cat_tipos_nodo` (15 filas)
- **Columnas:** `codigo` (character varying NOT NULL), `nombre` (character varying NOT NULL)
- **Constraints:**
  - `cat_tipos_nodo_codigo_not_null` (n): `NOT NULL codigo`
  - `cat_tipos_nodo_nombre_not_null` (n): `NOT NULL nombre`
  - `cat_tipos_nodo_pkey` (PRIMARY_KEY): `PRIMARY KEY (codigo)`

### `kag.comunidad` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `corrida_id` (uuid NOT NULL), `num` (integer NOT NULL), `nivel_jerarquico` (smallint NOT NULL), `padre_id` (uuid), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `comunidad_corrida_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (corrida_id) REFERENCES kag.comunidad_corrida(id) ON DELETE CASCADE`
  - `comunidad_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `comunidad_padre_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (padre_id) REFERENCES kag.comunidad(id)`
  - `comunidad_corrida_id_not_null` (n): `NOT NULL corrida_id`
  - `comunidad_id_not_null` (n): `NOT NULL id`
  - `comunidad_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `comunidad_nivel_jerarquico_not_null` (n): `NOT NULL nivel_jerarquico`
  - `comunidad_num_not_null` (n): `NOT NULL num`
  - `comunidad_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `comunidad_corrida_id_num_nivel_jerarquico_key` (UNIQUE): `UNIQUE (corrida_id, num, nivel_jerarquico)`
- **Triggers:**
  - `trg_hereda`: `CREATE TRIGGER trg_hereda BEFORE INSERT ON kag.comunidad FOR EACH ROW EXECUTE FUNCTION kag.hereda_nivel_corrida()`

### `kag.comunidad_corrida` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `valido_en` (timestamp with time zone NOT NULL), `conocido_en` (timestamp with time zone NOT NULL), `nivel_max` (smallint NOT NULL), `algoritmo` (character varying NOT NULL), `resolucion` (numeric NOT NULL), `semilla` (bigint NOT NULL), `n_aristas` (integer NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `comunidad_corrida_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `comunidad_corrida_algoritmo_not_null` (n): `NOT NULL algoritmo`
  - `comunidad_corrida_conocido_en_not_null` (n): `NOT NULL conocido_en`
  - `comunidad_corrida_created_at_not_null` (n): `NOT NULL created_at`
  - `comunidad_corrida_id_not_null1` (n): `NOT NULL id`
  - `comunidad_corrida_n_aristas_not_null` (n): `NOT NULL n_aristas`
  - `comunidad_corrida_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `comunidad_corrida_nivel_max_not_null` (n): `NOT NULL nivel_max`
  - `comunidad_corrida_resolucion_not_null` (n): `NOT NULL resolucion`
  - `comunidad_corrida_semilla_not_null` (n): `NOT NULL semilla`
  - `comunidad_corrida_valido_en_not_null` (n): `NOT NULL valido_en`
  - `comunidad_corrida_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.comunidad_miembro` (0 filas)
- **Columnas:** `comunidad_id` (uuid NOT NULL), `nodo_id` (uuid NOT NULL), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `comunidad_miembro_comunidad_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (comunidad_id) REFERENCES kag.comunidad(id) ON DELETE CASCADE`
  - `comunidad_miembro_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `comunidad_miembro_nodo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (nodo_id) REFERENCES kag.nodos(id)`
  - `comunidad_miembro_comunidad_id_not_null` (n): `NOT NULL comunidad_id`
  - `comunidad_miembro_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `comunidad_miembro_nodo_id_not_null` (n): `NOT NULL nodo_id`
  - `comunidad_miembro_pkey` (PRIMARY_KEY): `PRIMARY KEY (comunidad_id, nodo_id)`
- **Triggers:**
  - `trg_hereda`: `CREATE TRIGGER trg_hereda BEFORE INSERT ON kag.comunidad_miembro FOR EACH ROW EXECUTE FUNCTION kag.hereda_nivel_corrida()`

### `kag.comunidad_resumen` (0 filas)
- **Columnas:** `comunidad_id` (uuid NOT NULL), `texto` (text NOT NULL), `modelo` (character varying NOT NULL), `version_modelo` (character varying NOT NULL), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `comunidad_resumen_comunidad_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (comunidad_id) REFERENCES kag.comunidad(id) ON DELETE CASCADE`
  - `comunidad_resumen_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `comunidad_resumen_comunidad_id_not_null` (n): `NOT NULL comunidad_id`
  - `comunidad_resumen_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `comunidad_resumen_modelo_not_null` (n): `NOT NULL modelo`
  - `comunidad_resumen_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `comunidad_resumen_texto_not_null` (n): `NOT NULL texto`
  - `comunidad_resumen_version_modelo_not_null` (n): `NOT NULL version_modelo`
  - `comunidad_resumen_pkey` (PRIMARY_KEY): `PRIMARY KEY (comunidad_id)`
- **Triggers:**
  - `trg_hereda`: `CREATE TRIGGER trg_hereda BEFORE INSERT ON kag.comunidad_resumen FOR EACH ROW EXECUTE FUNCTION kag.hereda_nivel_corrida()`

### `kag.contraste` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `caso_id` (uuid NOT NULL), `afirmacion_a` (text NOT NULL), `fragmento_a_id` (uuid), `escala_a` (character varying NOT NULL), `afirmacion_b` (text), `fragmento_b_id` (uuid), `escala_b` (character varying), `tipo` (character varying NOT NULL), `estado` (character varying NOT NULL), `explicacion` (text), `propuesto_por` (character varying NOT NULL), `calificado_por` (uuid), `valid_from` (timestamp with time zone NOT NULL), `valid_to` (timestamp with time zone), `recorded_at` (timestamp with time zone NOT NULL), `superseded_at` (timestamp with time zone), `supersedes_id` (uuid), `es_validado_humano` (boolean NOT NULL), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `contraste_check` (CHECK): `CHECK ((((estado)::text <> 'explicada'::text) OR (explicacion IS NOT NULL)))`
  - `contraste_escala_a_check` (CHECK): `CHECK (((escala_a)::text = ANY (ARRAY[('campo'::character varying)::text, ('dato_oficial'::character varying)::text, ('medios'::character varying)::text, ('redes'::character varying)::text, ('actor'::character varying)::text])))`
  - `contraste_escala_b_check` (CHECK): `CHECK (((escala_b)::text = ANY (ARRAY[('campo'::character varying)::text, ('dato_oficial'::character varying)::text, ('medios'::character varying)::text, ('redes'::character varying)::text, ('actor'::character varying)::text])))`
  - `contraste_estado_check` (CHECK): `CHECK (((estado)::text = ANY (ARRAY[('abierta'::character varying)::text, ('explicada'::character varying)::text, ('sin_explicacion'::character varying)::text])))`
  - `contraste_propuesto_por_check` (CHECK): `CHECK (((propuesto_por)::text = ANY (ARRAY[('A2'::character varying)::text, ('persona'::character varying)::text])))`
  - `contraste_tipo_check` (CHECK): `CHECK (((tipo)::text = ANY (ARRAY[('coincidencia'::character varying)::text, ('contradiccion'::character varying)::text, ('vacio'::character varying)::text, ('diferencia'::character varying)::text])))`
  - `contraste_calificado_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (calificado_por) REFERENCES core.usuarios(id)`
  - `contraste_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `contraste_fragmento_a_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (fragmento_a_id) REFERENCES kag.documento_fragmento(id)`
  - `contraste_fragmento_b_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (fragmento_b_id) REFERENCES kag.documento_fragmento(id)`
  - `contraste_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `contraste_supersedes_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (supersedes_id) REFERENCES kag.contraste(id)`
  - `contraste_afirmacion_a_not_null` (n): `NOT NULL afirmacion_a`
  - `contraste_caso_id_not_null` (n): `NOT NULL caso_id`
  - `contraste_es_validado_humano_not_null` (n): `NOT NULL es_validado_humano`
  - `contraste_escala_a_not_null` (n): `NOT NULL escala_a`
  - `contraste_estado_not_null` (n): `NOT NULL estado`
  - `contraste_id_not_null` (n): `NOT NULL id`
  - `contraste_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `contraste_propuesto_por_not_null` (n): `NOT NULL propuesto_por`
  - `contraste_recorded_at_not_null` (n): `NOT NULL recorded_at`
  - `contraste_tipo_not_null` (n): `NOT NULL tipo`
  - `contraste_valid_from_not_null` (n): `NOT NULL valid_from`
  - `contraste_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.documento_fragmento` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `documento_id` (uuid NOT NULL), `orden` (integer NOT NULL), `pagina_o_minuto` (integer), `texto` (text NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `inicio_char` (integer), `fin_char` (integer), `texto_version` (integer NOT NULL)
- **Constraints:**
  - `ck_fragmento_offsets` (CHECK): `CHECK ((((inicio_char IS NULL) AND (fin_char IS NULL)) OR ((inicio_char >= 0) AND (fin_char > inicio_char))))`
  - `documento_fragmento_documento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (documento_id) REFERENCES kag.documento_fuente(id) ON DELETE CASCADE`
  - `documento_fragmento_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `documento_fragmento_documento_id_not_null` (n): `NOT NULL documento_id`
  - `documento_fragmento_id_not_null` (n): `NOT NULL id`
  - `documento_fragmento_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `documento_fragmento_orden_not_null` (n): `NOT NULL orden`
  - `documento_fragmento_texto_not_null` (n): `NOT NULL texto`
  - `documento_fragmento_texto_version_not_null` (n): `NOT NULL texto_version`
  - `documento_fragmento_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `documento_fragmento_documento_id_orden_key` (UNIQUE): `UNIQUE (documento_id, orden)`

### `kag.documento_fuente` (10 filas)
- **Columnas:** `id` (uuid NOT NULL), `core_documento_id` (uuid), `titulo` (character varying NOT NULL), `tipo` (character varying NOT NULL), `url` (character varying), `hash_contenido` (character), `fecha_ingesta` (timestamp with time zone NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `texto_version` (integer NOT NULL), `corpus_id` (smallint)
- **Constraints:**
  - `documento_fuente_core_documento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (core_documento_id) REFERENCES core.documentos(id)`
  - `documento_fuente_corpus_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (corpus_id) REFERENCES kag.cat_corpus(id)`
  - `documento_fuente_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `documento_fuente_fecha_ingesta_not_null` (n): `NOT NULL fecha_ingesta`
  - `documento_fuente_id_not_null` (n): `NOT NULL id`
  - `documento_fuente_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `documento_fuente_texto_version_not_null` (n): `NOT NULL texto_version`
  - `documento_fuente_tipo_not_null` (n): `NOT NULL tipo`
  - `documento_fuente_titulo_not_null` (n): `NOT NULL titulo`
  - `documento_fuente_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.embedding` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `fragmento_id` (uuid), `atributo_id` (uuid), `modelo` (character varying NOT NULL), `version_modelo` (character varying NOT NULL), `embedding` (vector NOT NULL), `nivel_clasificacion` (smallint NOT NULL), `created_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `embedding_check` (CHECK): `CHECK ((num_nonnulls(fragmento_id, atributo_id) = 1))`
  - `embedding_atributo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (atributo_id) REFERENCES kag.actor_profile_attribute(id) ON DELETE CASCADE`
  - `embedding_fragmento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (fragmento_id) REFERENCES kag.documento_fragmento(id) ON DELETE CASCADE`
  - `embedding_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `embedding_created_at_not_null` (n): `NOT NULL created_at`
  - `embedding_embedding_not_null` (n): `NOT NULL embedding`
  - `embedding_id_not_null` (n): `NOT NULL id`
  - `embedding_modelo_not_null` (n): `NOT NULL modelo`
  - `embedding_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `embedding_version_modelo_not_null` (n): `NOT NULL version_modelo`
  - `embedding_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.entity_merge_log` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `tipo_operacion` (character varying NOT NULL), `resultante_uid` (uuid NOT NULL), `usuario_id` (uuid NOT NULL), `fecha` (timestamp with time zone NOT NULL), `justificacion` (text NOT NULL), `reversible` (boolean NOT NULL)
- **Constraints:**
  - `entity_merge_log_tipo_operacion_check` (CHECK): `CHECK (((tipo_operacion)::text = ANY (ARRAY[('merge'::character varying)::text, ('split'::character varying)::text])))`
  - `entity_merge_log_resultante_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (resultante_uid) REFERENCES core.actores(actor_uid)`
  - `entity_merge_log_usuario_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (usuario_id) REFERENCES core.usuarios(id)`
  - `entity_merge_log_fecha_not_null` (n): `NOT NULL fecha`
  - `entity_merge_log_id_not_null` (n): `NOT NULL id`
  - `entity_merge_log_justificacion_not_null` (n): `NOT NULL justificacion`
  - `entity_merge_log_resultante_uid_not_null` (n): `NOT NULL resultante_uid`
  - `entity_merge_log_reversible_not_null` (n): `NOT NULL reversible`
  - `entity_merge_log_tipo_operacion_not_null` (n): `NOT NULL tipo_operacion`
  - `entity_merge_log_usuario_id_not_null` (n): `NOT NULL usuario_id`
  - `entity_merge_log_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.entity_merge_members` (0 filas)
- **Columnas:** `merge_log_id` (uuid NOT NULL), `actor_uid` (uuid NOT NULL), `rol` (character varying NOT NULL)
- **Constraints:**
  - `entity_merge_members_rol_check` (CHECK): `CHECK (((rol)::text = ANY (ARRAY[('absorbido'::character varying)::text, ('resultante'::character varying)::text, ('escindido'::character varying)::text])))`
  - `entity_merge_members_actor_uid_fkey` (FOREIGN_KEY): `FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid)`
  - `entity_merge_members_merge_log_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (merge_log_id) REFERENCES kag.entity_merge_log(id) ON DELETE CASCADE`
  - `entity_merge_members_actor_uid_not_null` (n): `NOT NULL actor_uid`
  - `entity_merge_members_merge_log_id_not_null` (n): `NOT NULL merge_log_id`
  - `entity_merge_members_rol_not_null` (n): `NOT NULL rol`
  - `entity_merge_members_pkey` (PRIMARY_KEY): `PRIMARY KEY (merge_log_id, actor_uid, rol)`

### `kag.hipotesis` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `enunciado` (text NOT NULL), `caso_id` (uuid), `origen` (character varying NOT NULL), `estado` (character varying NOT NULL), `nivel_confianza` (character varying), `created_at` (timestamp with time zone NOT NULL), `created_by` (uuid), `nivel_clasificacion` (smallint NOT NULL)
- **Constraints:**
  - `hipotesis_estado_check` (CHECK): `CHECK (((estado)::text = ANY (ARRAY[('propuesta'::character varying)::text, ('en_contraste'::character varying)::text, ('sostenida'::character varying)::text, ('refutada'::character varying)::text, ('archivada'::character varying)::text])))`
  - `hipotesis_nivel_confianza_check` (CHECK): `CHECK (((nivel_confianza)::text = ANY (ARRAY[('baja'::character varying)::text, ('media'::character varying)::text, ('alta'::character varying)::text])))`
  - `hipotesis_origen_check` (CHECK): `CHECK (((origen)::text = ANY (ARRAY[('A2'::character varying)::text, ('persona'::character varying)::text, ('modelo'::character varying)::text])))`
  - `hipotesis_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `hipotesis_created_by_fkey` (FOREIGN_KEY): `FOREIGN KEY (created_by) REFERENCES core.usuarios(id)`
  - `hipotesis_nivel_clasificacion_fkey` (FOREIGN_KEY): `FOREIGN KEY (nivel_clasificacion) REFERENCES core.cat_clasificacion(nivel)`
  - `hipotesis_created_at_not_null` (n): `NOT NULL created_at`
  - `hipotesis_enunciado_not_null` (n): `NOT NULL enunciado`
  - `hipotesis_estado_not_null` (n): `NOT NULL estado`
  - `hipotesis_id_not_null` (n): `NOT NULL id`
  - `hipotesis_nivel_clasificacion_not_null` (n): `NOT NULL nivel_clasificacion`
  - `hipotesis_origen_not_null` (n): `NOT NULL origen`
  - `hipotesis_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.hipotesis_en_salida` (0 filas)
- **Columnas:** `output_id` (uuid NOT NULL), `hipotesis_id` (uuid NOT NULL), `rotulo` (character varying NOT NULL)
- **Constraints:**
  - `hipotesis_en_salida_rotulo_check` (CHECK): `CHECK (((rotulo)::text = 'HIPÓTESIS'::text))`
  - `hipotesis_en_salida_hipotesis_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (hipotesis_id) REFERENCES kag.hipotesis(id)`
  - `hipotesis_en_salida_output_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (output_id) REFERENCES core.output_contracts(id)`
  - `hipotesis_en_salida_hipotesis_id_not_null` (n): `NOT NULL hipotesis_id`
  - `hipotesis_en_salida_output_id_not_null` (n): `NOT NULL output_id`
  - `hipotesis_en_salida_rotulo_not_null` (n): `NOT NULL rotulo`
  - `hipotesis_en_salida_pkey` (PRIMARY_KEY): `PRIMARY KEY (output_id, hipotesis_id)`
- **Triggers:**
  - `trg_hipotesis_salida`: `CREATE TRIGGER trg_hipotesis_salida BEFORE INSERT ON kag.hipotesis_en_salida FOR EACH ROW EXECUTE FUNCTION kag.chk_hipotesis_en_salida()`

### `kag.hipotesis_evidencia` (0 filas)
- **Columnas:** `hipotesis_id` (uuid NOT NULL), `fragmento_id` (uuid NOT NULL), `sentido` (character varying NOT NULL)
- **Constraints:**
  - `hipotesis_evidencia_sentido_check` (CHECK): `CHECK (((sentido)::text = ANY (ARRAY[('a_favor'::character varying)::text, ('en_contra'::character varying)::text])))`
  - `hipotesis_evidencia_fragmento_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (fragmento_id) REFERENCES kag.documento_fragmento(id)`
  - `hipotesis_evidencia_hipotesis_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (hipotesis_id) REFERENCES kag.hipotesis(id) ON DELETE CASCADE`
  - `hipotesis_evidencia_fragmento_id_not_null` (n): `NOT NULL fragmento_id`
  - `hipotesis_evidencia_hipotesis_id_not_null` (n): `NOT NULL hipotesis_id`
  - `hipotesis_evidencia_sentido_not_null` (n): `NOT NULL sentido`
  - `hipotesis_evidencia_pkey` (PRIMARY_KEY): `PRIMARY KEY (hipotesis_id, fragmento_id)`

### `kag.metrica_nodo` (0 filas)
- **Columnas:** `nodo_id` (uuid NOT NULL), `periodo` (date NOT NULL), `metrica` (character varying NOT NULL), `valor` (numeric NOT NULL), `es_critico` (boolean NOT NULL)
- **Constraints:**
  - `metrica_nodo_nodo_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (nodo_id) REFERENCES kag.nodos(id)`
  - `metrica_nodo_es_critico_not_null` (n): `NOT NULL es_critico`
  - `metrica_nodo_metrica_not_null` (n): `NOT NULL metrica`
  - `metrica_nodo_nodo_id_not_null` (n): `NOT NULL nodo_id`
  - `metrica_nodo_periodo_not_null` (n): `NOT NULL periodo`
  - `metrica_nodo_valor_not_null` (n): `NOT NULL valor`
  - `metrica_nodo_pkey` (PRIMARY_KEY): `PRIMARY KEY (nodo_id, periodo, metrica)`

### `kag.nodos` (2202 filas)
- **Columnas:** `id` (uuid NOT NULL), `tipo` (character varying NOT NULL), `ref_id` (uuid NOT NULL), `etiqueta` (character varying), `created_at` (timestamp with time zone NOT NULL), `updated_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `nodos_tipo_fk` (FOREIGN_KEY): `FOREIGN KEY (tipo) REFERENCES kag.cat_tipos_nodo(codigo)`
  - `nodos_created_at_not_null` (n): `NOT NULL created_at`
  - `nodos_id_not_null` (n): `NOT NULL id`
  - `nodos_ref_id_not_null` (n): `NOT NULL ref_id`
  - `nodos_tipo_not_null` (n): `NOT NULL tipo`
  - `nodos_updated_at_not_null` (n): `NOT NULL updated_at`
  - `nodos_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `nodos_tipo_ref_id_key` (UNIQUE): `UNIQUE (tipo, ref_id)`
- **Triggers:**
  - `trg_nodo_toca`: `CREATE TRIGGER trg_nodo_toca BEFORE UPDATE ON kag.nodos FOR EACH ROW EXECUTE FUNCTION kag.nodo_toca()`

### `kag.objetivo` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `caso_id` (uuid NOT NULL), `descripcion` (text NOT NULL), `tipo` (character varying), `valid_from` (timestamp with time zone NOT NULL), `valid_to` (timestamp with time zone)
- **Constraints:**
  - `objetivo_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id) ON DELETE CASCADE`
  - `objetivo_caso_id_not_null` (n): `NOT NULL caso_id`
  - `objetivo_descripcion_not_null` (n): `NOT NULL descripcion`
  - `objetivo_id_not_null` (n): `NOT NULL id`
  - `objetivo_valid_from_not_null` (n): `NOT NULL valid_from`
  - `objetivo_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.saturacion` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `caso_id` (uuid NOT NULL), `iteracion` (integer NOT NULL), `nuevas_afirmaciones` (integer NOT NULL), `cambia_comprension` (boolean NOT NULL), `decidido_por` (uuid), `fecha` (date NOT NULL)
- **Constraints:**
  - `saturacion_nuevas_afirmaciones_check` (CHECK): `CHECK ((nuevas_afirmaciones >= 0))`
  - `saturacion_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `saturacion_decidido_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (decidido_por) REFERENCES core.usuarios(id)`
  - `saturacion_cambia_comprension_not_null` (n): `NOT NULL cambia_comprension`
  - `saturacion_caso_id_not_null` (n): `NOT NULL caso_id`
  - `saturacion_fecha_not_null` (n): `NOT NULL fecha`
  - `saturacion_id_not_null` (n): `NOT NULL id`
  - `saturacion_iteracion_not_null` (n): `NOT NULL iteracion`
  - `saturacion_nuevas_afirmaciones_not_null` (n): `NOT NULL nuevas_afirmaciones`
  - `saturacion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`
  - `saturacion_caso_id_iteracion_key` (UNIQUE): `UNIQUE (caso_id, iteracion)`

### `kag.vacio_informacion` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `descripcion` (text NOT NULL), `indicador_id` (uuid), `brecha_id` (uuid), `razon` (text), `propuesta` (text), `estado` (character varying NOT NULL)
- **Constraints:**
  - `vacio_informacion_estado_check` (CHECK): `CHECK (((estado)::text = ANY (ARRAY[('abierto'::character varying)::text, ('en_brecha'::character varying)::text, ('cerrado'::character varying)::text, ('descartado'::character varying)::text])))`
  - `vacio_informacion_brecha_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (brecha_id) REFERENCES ind.brecha(id)`
  - `vacio_informacion_indicador_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (indicador_id) REFERENCES ind.indicador(id)`
  - `vacio_informacion_descripcion_not_null` (n): `NOT NULL descripcion`
  - `vacio_informacion_estado_not_null` (n): `NOT NULL estado`
  - `vacio_informacion_id_not_null` (n): `NOT NULL id`
  - `vacio_informacion_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `kag.validacion_hallazgo` (0 filas)
- **Columnas:** `id` (uuid NOT NULL), `caso_id` (uuid NOT NULL), `hallazgo_ref` (character varying NOT NULL), `nivel_confianza` (character varying NOT NULL), `justificacion` (text NOT NULL), `decidido_por` (uuid), `fecha` (date NOT NULL)
- **Constraints:**
  - `validacion_hallazgo_nivel_confianza_check` (CHECK): `CHECK (((nivel_confianza)::text = ANY (ARRAY[('baja'::character varying)::text, ('media'::character varying)::text, ('alta'::character varying)::text])))`
  - `validacion_hallazgo_caso_id_fkey` (FOREIGN_KEY): `FOREIGN KEY (caso_id) REFERENCES core.casos(id)`
  - `validacion_hallazgo_decidido_por_fkey` (FOREIGN_KEY): `FOREIGN KEY (decidido_por) REFERENCES core.usuarios(id)`
  - `validacion_hallazgo_caso_id_not_null` (n): `NOT NULL caso_id`
  - `validacion_hallazgo_fecha_not_null` (n): `NOT NULL fecha`
  - `validacion_hallazgo_hallazgo_ref_not_null` (n): `NOT NULL hallazgo_ref`
  - `validacion_hallazgo_id_not_null` (n): `NOT NULL id`
  - `validacion_hallazgo_justificacion_not_null` (n): `NOT NULL justificacion`
  - `validacion_hallazgo_nivel_confianza_not_null` (n): `NOT NULL nivel_confianza`
  - `validacion_hallazgo_pkey` (PRIMARY_KEY): `PRIMARY KEY (id)`

### `legacy._hojas` (86 filas)
- **Columnas:** `hoja` (text NOT NULL), `tabla` (text NOT NULL), `columnas` (integer NOT NULL), `filas` (integer NOT NULL), `cargado_at` (timestamp with time zone NOT NULL)
- **Constraints:**
  - `_hojas_cargado_at_not_null` (n): `NOT NULL cargado_at`
  - `_hojas_columnas_not_null` (n): `NOT NULL columnas`
  - `_hojas_filas_not_null` (n): `NOT NULL filas`
  - `_hojas_hoja_not_null` (n): `NOT NULL hoja`
  - `_hojas_tabla_not_null` (n): `NOT NULL tabla`
  - `_hojas_pkey` (PRIMARY_KEY): `PRIMARY KEY (hoja)`

### `legacy.bridge_actor_grupo` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `bridge_actor_grupo_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_actor_grupo_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_alerta_actor` (162 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text)
- **Constraints:**
  - `bridge_alerta_actor_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_alerta_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_alerta_actorestado` (5 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `bridge_alerta_actorestado_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_alerta_actorestado_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_alerta_demandas` (231 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `bridge_alerta_demandas_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_alerta_demandas_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_alerta_recurso` (32 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `bridge_alerta_recurso_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_alerta_recurso_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_capacitacion_participant` (9 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `bridge_capacitacion_participant_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_capacitacion_participant_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_actor` (80 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `bridge_caso_actor_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_actor_estado` (61 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `bridge_caso_actor_estado_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_actor_estado_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_actorestado` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `bridge_caso_actorestado_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_actorestado_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_causas` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text)
- **Constraints:**
  - `bridge_caso_causas_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_causas_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_demandas` (12 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `bridge_caso_demandas_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_demandas_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_depto` (87 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text)
- **Constraints:**
  - `bridge_caso_depto_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_depto_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_descencadenantes` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text)
- **Constraints:**
  - `bridge_caso_descencadenantes_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_descencadenantes_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_impulsores` (5 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text)
- **Constraints:**
  - `bridge_caso_impulsores_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_impulsores_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_ineteres_comunes` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text)
- **Constraints:**
  - `bridge_caso_ineteres_comunes_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_ineteres_comunes_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_intereses` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `bridge_caso_intereses_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_intereses_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_medios` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text)
- **Constraints:**
  - `bridge_caso_medios_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_medios_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_necesidades` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `bridge_caso_necesidades_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_necesidades_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_posiciones` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `bridge_caso_posiciones_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_posiciones_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_caso_recurso` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `bridge_caso_recurso_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_caso_recurso_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_clima_actor` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `bridge_clima_actor_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_clima_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_clima_actor_estado` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `bridge_clima_actor_estado_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_clima_actor_estado_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_nodo_actor` (3 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text)
- **Constraints:**
  - `bridge_nodo_actor_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_nodo_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_radar_actor` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text)
- **Constraints:**
  - `bridge_radar_actor_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_radar_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_reporte_actor` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `bridge_reporte_actor_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_reporte_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_reporte_actor_estado` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `bridge_reporte_actor_estado_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_reporte_actor_estado_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.bridge_sectorista_departamento` (27 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `bridge_sectorista_departamento_fila_n_not_null` (n): `NOT NULL fila_n`
  - `bridge_sectorista_departamento_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_acciones_hitos` (8 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text)
- **Constraints:**
  - `dim_acciones_hitos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_acciones_hitos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_actores` (828 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text)
- **Constraints:**
  - `dim_actores_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_actores_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_actores_estado` (108 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text)
- **Constraints:**
  - `dim_actores_estado_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_actores_estado_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_alertas` (83 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text), `c17` (text), `c18` (text), `c19` (text), `c20` (text), `c21` (text), `c22` (text), `c23` (text), `c24` (text), `c25` (text), `c26` (text), `c27` (text), `c28` (text), `c29` (text), `c30` (text), `c31` (text)
- **Constraints:**
  - `dim_alertas_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_alertas_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_anuncios_acuerdos` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text)
- **Constraints:**
  - `dim_anuncios_acuerdos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_anuncios_acuerdos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_area_responsable` (66 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `dim_area_responsable_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_area_responsable_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_autoridades` (2 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text)
- **Constraints:**
  - `dim_autoridades_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_autoridades_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_capacitaciones` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text), `c17` (text), `c18` (text), `c19` (text), `c20` (text)
- **Constraints:**
  - `dim_capacitaciones_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_capacitaciones_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_causas` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text)
- **Constraints:**
  - `dim_causas_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_causas_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_climasocial` (7 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text), `c17` (text), `c18` (text), `c19` (text), `c20` (text), `c21` (text), `c22` (text), `c23` (text), `c24` (text), `c25` (text), `c26` (text), `c27` (text), `c28` (text)
- **Constraints:**
  - `dim_climasocial_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_climasocial_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_climasocial_focalizado` (6 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text), `c17` (text), `c18` (text), `c19` (text), `c20` (text), `c21` (text), `c22` (text), `c23` (text), `c24` (text), `c25` (text), `c26` (text)
- **Constraints:**
  - `dim_climasocial_focalizado_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_climasocial_focalizado_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_coordinacion_tecnica` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text)
- **Constraints:**
  - `dim_coordinacion_tecnica_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_coordinacion_tecnica_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_demandas` (325 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text)
- **Constraints:**
  - `dim_demandas_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_demandas_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_departamentos` (27 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text)
- **Constraints:**
  - `dim_departamentos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_departamentos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_descencadenantes` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text)
- **Constraints:**
  - `dim_descencadenantes_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_descencadenantes_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_destinatarios_fijos` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text)
- **Constraints:**
  - `dim_destinatarios_fijos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_destinatarios_fijos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_distritos` (698 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text)
- **Constraints:**
  - `dim_distritos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_distritos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_entidad_responsable` (23 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `dim_entidad_responsable_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_entidad_responsable_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_estado_proceso` (5 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text)
- **Constraints:**
  - `dim_estado_proceso_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_estado_proceso_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_hitos` (12 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text)
- **Constraints:**
  - `dim_hitos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_hitos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_impulsores` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text)
- **Constraints:**
  - `dim_impulsores_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_impulsores_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_intervencion` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text)
- **Constraints:**
  - `dim_intervencion_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_intervencion_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_locales` (27 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text)
- **Constraints:**
  - `dim_locales_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_locales_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_medios` (0 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `dim_medios_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_medios_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_mesas_grupos` (21 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text), `c17` (text), `c18` (text), `c19` (text), `c20` (text), `c21` (text), `c22` (text), `c23` (text)
- **Constraints:**
  - `dim_mesas_grupos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_mesas_grupos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_nivel_alertas` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text)
- **Constraints:**
  - `dim_nivel_alertas_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_nivel_alertas_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_organizacion` (224 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text)
- **Constraints:**
  - `dim_organizacion_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_organizacion_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_paso_proceso` (3 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `dim_paso_proceso_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_paso_proceso_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_paso_proceso_caso` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text)
- **Constraints:**
  - `dim_paso_proceso_caso_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_paso_proceso_caso_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_perfil` (3 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text)
- **Constraints:**
  - `dim_perfil_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_perfil_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_provincias` (70 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text)
- **Constraints:**
  - `dim_provincias_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_provincias_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_punto_focal` (17 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text)
- **Constraints:**
  - `dim_punto_focal_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_punto_focal_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_recurso_pesca` (37 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text)
- **Constraints:**
  - `dim_recurso_pesca_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_recurso_pesca_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_redaccion` (51 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text)
- **Constraints:**
  - `dim_redaccion_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_redaccion_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_reporte_rapido` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text), `c17` (text), `c18` (text), `c19` (text), `c20` (text), `c21` (text), `c22` (text), `c23` (text), `c24` (text), `c25` (text)
- **Constraints:**
  - `dim_reporte_rapido_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_reporte_rapido_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_responsable` (3 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text)
- **Constraints:**
  - `dim_responsable_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_responsable_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_riesgos` (3 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text)
- **Constraints:**
  - `dim_riesgos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_riesgos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_rol_actor` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `dim_rol_actor_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_rol_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_sectoristas` (15 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text)
- **Constraints:**
  - `dim_sectoristas_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_sectoristas_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_tipo_actor` (3 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text)
- **Constraints:**
  - `dim_tipo_actor_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_tipo_actor_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_tipo_actor_radar` (3 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text)
- **Constraints:**
  - `dim_tipo_actor_radar_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_tipo_actor_radar_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_tipo_cambio` (6 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `dim_tipo_cambio_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_tipo_cambio_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_tipo_caso` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `dim_tipo_caso_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_tipo_caso_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_tipo_org` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text)
- **Constraints:**
  - `dim_tipo_org_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_tipo_org_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_tipo_proceso` (4 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text)
- **Constraints:**
  - `dim_tipo_proceso_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_tipo_proceso_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_tipo_sector` (3 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `dim_tipo_sector_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_tipo_sector_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_tipo_tematica` (7 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text)
- **Constraints:**
  - `dim_tipo_tematica_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_tipo_tematica_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.dim_unidades_organicas_responsa` (27 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text)
- **Constraints:**
  - `dim_unidades_organicas_responsa_fila_n_not_null` (n): `NOT NULL fila_n`
  - `dim_unidades_organicas_responsa_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.fact_analisis_casos` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text), `c17` (text), `c18` (text), `c19` (text), `c20` (text), `c21` (text), `c22` (text), `c23` (text), `c24` (text), `c25` (text), `c26` (text)
- **Constraints:**
  - `fact_analisis_casos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `fact_analisis_casos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.fact_casos` (35 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text), `c17` (text), `c18` (text), `c19` (text), `c20` (text), `c21` (text), `c22` (text), `c23` (text), `c24` (text), `c25` (text), `c26` (text), `c27` (text), `c28` (text), `c29` (text)
- **Constraints:**
  - `fact_casos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `fact_casos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.fact_hechos_casos` (80 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text)
- **Constraints:**
  - `fact_hechos_casos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `fact_hechos_casos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.fact_historial_estado` (27 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text)
- **Constraints:**
  - `fact_historial_estado_fila_n_not_null` (n): `NOT NULL fila_n`
  - `fact_historial_estado_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.fact_nodo` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text)
- **Constraints:**
  - `fact_nodo_fila_n_not_null` (n): `NOT NULL fila_n`
  - `fact_nodo_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.fact_proceso_caso` (36 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text)
- **Constraints:**
  - `fact_proceso_caso_fila_n_not_null` (n): `NOT NULL fila_n`
  - `fact_proceso_caso_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.fact_proceso_reporte` (99 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text)
- **Constraints:**
  - `fact_proceso_reporte_fila_n_not_null` (n): `NOT NULL fila_n`
  - `fact_proceso_reporte_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.fact_red_radar` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text)
- **Constraints:**
  - `fact_red_radar_fila_n_not_null` (n): `NOT NULL fila_n`
  - `fact_red_radar_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.log_accesos` (857 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text)
- **Constraints:**
  - `log_accesos_fila_n_not_null` (n): `NOT NULL fila_n`
  - `log_accesos_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.log_envios` (17 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text)
- **Constraints:**
  - `log_envios_fila_n_not_null` (n): `NOT NULL fila_n`
  - `log_envios_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`

### `legacy.respuestas_de_formulario_1` (1 filas)
- **Columnas:** `fila_n` (integer NOT NULL), `c01` (text), `c02` (text), `c03` (text), `c04` (text), `c05` (text), `c06` (text), `c07` (text), `c08` (text), `c09` (text), `c10` (text), `c11` (text), `c12` (text), `c13` (text), `c14` (text), `c15` (text), `c16` (text), `c17` (text), `c18` (text), `c19` (text), `c20` (text), `c21` (text), `c22` (text), `c23` (text)
- **Constraints:**
  - `respuestas_de_formulario_1_fila_n_not_null` (n): `NOT NULL fila_n`
  - `respuestas_de_formulario_1_pkey` (PRIMARY_KEY): `PRIMARY KEY (fila_n)`
