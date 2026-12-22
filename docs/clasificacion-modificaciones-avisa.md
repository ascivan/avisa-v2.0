# Clasificación de modificaciones — Proyecto AVISA (V1.2)

Criterio:
- **Simple:** cambio de interfaz, etiqueta, campo, filtro, badge, columna, botón o regla local acotada; sin nuevo modelo de datos ni máquina de estados.
- **Compleja:** nuevo modelo de datos, módulo/vista nueva, máquina de estados, herencia en cascada, auditoría de accesos, extracción con IA, carga masiva o integración externa.

---

## 2.1. RF-01 — Actores y Listas de Asistencia

### Simples
- **A-S1** Listado: marca **"Priorizado"** (badge) y filtro por **Región** (incluida "Nacional").
- **A-S2** Listado: visibilidad del correo según rol (enmascarado para no autorizados).
- **A-S3** Listado: icono de copiado de teléfono y/o correo; "sin dato" si no existe.
- **A-S4** Registro/Edición: escala de **5 niveles de identificación** (IDENTIFICADO_DNI, IDENTIFICADO_OTRO_DOC, IDENTIFICADO_SIN_DOC, SEUDONIMO, COLECTIVO_ANONIMO).
- **A-S5** Registro/Edición: ubicación territorial **Región › Provincia › Distrito** (heredada y editable).
- **A-S6** Registro/Edición: marca **"Priorizado"** (manual/automática).
- **A-S7** Registro/Edición: **sugerencias de coincidencia** al escribir nombre/organización.
- **A-S8** Registro/Edición: **conservación de institución y cargo por sesión**.
- **A-S9** Registro/Edición: **alta rápida** de actor/organización.
- **A-S10** Consulta: mismo criterio de visibilidad por rol.
- **A-S11** Exportar: opción **"Con datos de contacto"**.
- **A-S12** Lista temporal: botón **"Enviar mensaje"** en la barra flotante.
- **A-S13** Lista temporal: DNI/Celular con **"sin dato"** cuando no hay ficha personal.
- **A-S14** **Fusionar actores duplicados** (acción de Dirección).
- **A-S15** **Historial de asistencia por actor**.
- **A-S16** **Carga masiva** de actores y organizaciones (plantilla, vista previa, validación).
- **A-S17** **Entidades orgánicas y responsables por local**.

### Complejas
- **A-C1** **Seguimiento de alias** (múltiples alias con tipo y vigencia).
- **A-C2** **Auditoría de accesos** a datos personales (consulta/exportación).
- **A-C3** **PIDE-RENIEC** (futuro, fuera de alcance).

---

## 2.2. RF-02 — Alertas Tempranas

### Simples
- **AT-S1** Listado: marca **"Priorizado"**.
- **AT-S2** Listado: filtros **Distrito** (buscador INEI) y **Región** (con "Nacional").
- **AT-S3** Listado: filtros activos persistidos en la **URL**.
- **AT-S4** Enlace directo para abrir el panel de **nueva alerta**.
- **AT-S5** Anular: acción masiva **"Eliminar (N)"**.
- **AT-S6** Anular: acción **"Restaurar"** sobre registros anulados.
- **AT-S7** Listado: selector **"Archivo (Activas)"** para incluir anulados.
- **AT-S8** Exportar: columnas del reporte (código, título, estado, riesgo, región, provincia, distrito, fecha de reporte, última modificación, código del caso vinculado, último revisor).
- **AT-S9** Registro/Edición: **herencia de la región** del caso y aviso transitorio de 4 s.
- **AT-S10** Registro: catálogo de **Prioridad** (4 filas) y priorización automática si riesgo Alto.
- **AT-S11** Revisión/Aprobación: **regla de visibilidad** (no difundir sin aprobación de Dirección).
- **AT-S12** WhatsApp: **control de costos** (tope configurable).

### Complejas
- **AT-C1** **Matriz de roles** (9 roles) y **6 niveles de clasificación** (0 a 5).
- **AT-C2** **Política documental única** en adjuntos.
- **AT-C3** **Evolución futura** (escalamiento automático, notificaciones multicanal, pipeline IA) — fuera de alcance.

---

## 2.3. RF-03 — Casos y Expediente Integral

### Simples
- **C-S1** Listado: marca **"Priorizado"** en tarjetas y listado.
- **C-S2** Registro: si el nivel de riesgo es **Alto**, marcar automáticamente **"Priorizado"**.
- **C-S3** Registro/Edición: **herencia en cascada** hacia actores, organizaciones y compromisos (región por defecto).
- **C-S4** Registro: **posición, rol y agenda** del actor al vincularlo.
- **C-S5** Editar: **Historial de posiciones** en el panel de relaciones.
- **C-S6** Registro de hechos: marca **"Crítico"** (Sí/No), insignia y filtro.
- **C-S7** **Secciones reordenables y plegables** (orden guardado y aplicado a impresión).
- **C-S8** **Historial de posiciones defendidas** (acordeón cronológico versionado).
- **C-S9** Imprimir: respetar el **orden de secciones** definido por el usuario.
- **C-S10** Consultar detalle: acceso a **Historial de posiciones**.
- **C-S11** Anular: **anulación en cascada** y acción **"Restaurar"**.
- **C-S12** **Archivar caso / Reabrir caso** (máquina Abierto → Archivado → Anulado).
- **C-S13** Exportar: **Matriz del caso** (Excel).
- **C-S14** Exportar: **trazabilidad con los 17 anexos** de la Guía institucional.
- **C-S15** **Extracción asistida con IA** (modelo visual de referencia).

### Complejas
- **C-C1** **Extracción asistida con IA** con backend real (futuro).
- **C-C2** **Historial de conflictividad territorial** (futuro).
- **C-C3** **Política documental única** en documentos/evidencias.

---

## 2.4. RF-05 — Compromisos

### Simples
- **CO-S1** Listado: columnas **Código, Región, Compromiso (redacción), Tipo de compromiso, Estado y Área responsable**.
- **CO-S2** Listado: pestañas **Vigentes · Cumplidos · Desestimados · Todos**.
- **CO-S3** Listado: selector de vistas **Lista · Indicadores**.
- **CO-S4** Listado: filtros **Región, Área responsable, Tipo de compromiso, Origen y Temática**.
- **CO-S5** Listado: **franja de resumen** (Establecidos y desglose de Vigentes) y botón informativo.
- **CO-S6** Listado: orden por defecto (vencidos primero).
- **CO-S7** Exportar: **formato PDF** con código legible y ancho ajustado.
- **CO-S8** Exportar: **Matriz Anexo 14** y **Reporte Mensual**.
- **CO-S9** **Control de acceso por roles** en Compromisos.
- **CO-S10** **Catálogos administrables** (etiquetas sin alterar códigos).
- **CO-S11** **Carga masiva** de compromisos e hitos (plantilla, vista previa, validación).
- **CO-S12** **Actualización de estados** entre hitos y compromisos en ambos sentidos.

### Complejas
- **CO-C1** **Modelo del compromiso**: ciclo de vida, **4 estados calculados** e **hitos**.
- **CO-C2** **Gestión de hitos** (código, texto, área, estado, fecha, usuario).
- **CO-C3** **Ficha del Compromiso** (cabecera, metadatos, adjuntos, hitos).
- **CO-C4** **Vista de Indicadores** (ventana temporal, tabla jerárquica, gráficos).
- **CO-C5** **Bandeja de validación**, alertas operativas y reportes (24 h, cortes mensuales).
- **CO-C6** **Modelo de datos** (relación con espacio de diálogo, demanda, tipo, origen, auditoría).
- **CO-C7** **Evolución futura** (notificaciones multicanal, subtipos) — fuera de alcance.

---

## 2.5. Requerimientos Transversales

### Simples
- **T-S1** **Filtro de Región** en listados de Actores, Organizaciones/Instituciones y Alertas.
- **T-S2** **Marca "Priorizado" unificada** (badge, filtro y orden en listados).
- **T-S3** **Sugerencias de coincidencia** (ámbito territorial del caso).
- **T-S4** **Ayudas contextuales desactivables** (ventanas emergentes y mensajes incrustados).
- **T-S5** **Módulos fuera de alcance** (retirar del menú lateral: Panorama territorial, Clima social, Reuniones, Resultados, Documentos independiente y Locales/Mapa).
- **T-S6** **Política documental única** (documento tipado con clasificación y auditoría).

### Complejas
- **T-C1** **Herencia territorial en cascada** (región, ubicación y clasificación 0–5) con control de ediciones manuales y confirmaciones.
- **T-C2** **Importación y exportación automática de la Matriz de Conflictos** (25 columnas, endpoint dedicado).
- **T-C3** **Estándar documental** (ortografía institucional, párrafos completos, fechas consistentes).

---

## 2.6–2.8. Secciones futuras (fuera de alcance v1.2)

- **F1** RED-RADAR PRODUCE (puntos focales, capacidades, ciclo de instalación, bandeja de señales, productos oficiales, coordinación concurrente, protección de informantes, PAR, ingesta multimedios).
- **F2** Arquitectura de indicadores por nivel de madurez y cierre de brechas de datos.
- **F3** Visión arquitectónica de largo plazo, KAG, gobernanza multi-agente e institucionalización.
- **F4** Caso demostrativo Piura (PIP Laboratorio SANIPES – Sechura).

---

## 3. Planificación (referencia)

- **P0:** protección de datos personales (descifrado controlado y auditoría), flujo de aprobación de alertas, cuatro estados del compromiso.
- **P1:** integridad referencial, anulaciones en cascada, hitos, Matriz de Conflictos por API, UML, módulo de Compromisos completo, herencia en cascada, filtro de Región, entidades orgánicas, clasificación y Priorizado, posición/rol/agenda, sugerencias, alta rápida, cargas masivas, actualización de estados.
- **P2:** reportes PDF, vistas Lista/Indicadores/Ficha, diccionarios, módulos fuera de alcance, demandas por caso, avisos de región, secciones reordenables, matriz del caso, hechos críticos, historial de posiciones, ayudas contextuales, extracción con IA.

---

## 4. Puntos pendientes de validación (no implementables sin confirmación)

- Estructuras de Compromisos con 4 estados e hitos sin plazo.
- Eliminación de columnas Fuente, Fecha y Plazo del listado de compromisos.
- Campo "Naturaleza" en el registro de compromisos.
- Compromisos históricos sin espacio de diálogo.
- Propagación inversa de estados en compromisos.
- Catálogo de Prioridad de Alerta (4 filas) y matriz de destinatarios.
- Trazabilidad con los 17 anexos de la Guía.
- Taxonomía de estados de Compromisos y descarte de SESIGUE.
- Campos "Nueva actualización" / "Última actualización" y columna Región.
- Estado "Cerrado" en reportes ejecutivos.
