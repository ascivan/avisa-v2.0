# Pendientes y evolución futura por vista

Contraste de la lista de pendientes con `docs/Documento de Modificaciones - Proyecto AVISA.md` (v1.2).  
Criterio: lo **tachado** en el documento se considera cerrado; lo que no está tachado y aparece en las secciones 2.x/3.x se considera pendiente; lo marcado con 🔮 es evolución futura.

---

## 1. Estado de los pendientes planteados

| Idea | Vista | Estado según el documento | Observación |
| --- | --- | --- | --- |
| Catálogos administrables de Compromisos | Compromisos / Administración | **Cerrado** (tachado en 2.4) | Ya existe `/administracion` → Catálogos. Verificar que cubra Tipo de compromiso, Temática, Tipo de espacio, Nivel de gobierno, Rol en el espacio, Tipologías, Tipo de documento, Prioridad de alerta y Estados del compromiso. |
| Carga masiva de compromisos e hitos | Compromisos | **Cerrado** (tachado en 2.4) | El `matriz-importar` actual es de la Matriz del equipo, no la carga general de compromisos/hitos. Si no existe el flujo de plantilla + vista previa + validación, hay que reabrirlo. |
| Importación y exportación automática de la Matriz de Conflictos | Matriz de conflictividad / Compromisos | **Pendiente** (2.5) | Existe previsualización CSV y un script manual; falta el endpoint de aplicación automática y la exportación reimportable con código de caso. |
| Carga masiva de actores y organizaciones desde Excel | Actores / Organizaciones | **Pendiente** (2.1) | No hay flujo de plantilla, vista previa, validación y confirmación. |
| Auditoría de consultas y exportaciones de datos personales | Actores / Organizaciones / toda la app | **Pendiente** (2.1, P0) | La protección PII está desactivada temporalmente; falta registrar accesos y exportaciones de correo, DNI y celular. |
| Reportes de calidad | Reportes / toda la app | **Pendiente** (P2) | Incluye estandarización y control de calidad documental. |
| Estandarizar los reportes PDF | Reportes / exportaciones | **Pendiente** (P2) | Los PDF existen por entidad, pero falta un estándar único de formato y columnas. |
| Matriz del caso | Casos | **Pendiente / retirada de Exportar** (2.3, P2) | La exportación «Matriz del caso» se retiró y se centralizó en `/anexos`. La vista/matriz del caso sigue en P2. |
| Hechos críticos | Casos (detalle) | **Cerrado** (tachado en 2.3) | Ya existe la marca Crítico y el filtro `soloCriticos` en la línea de tiempo. |
| Ayudas contextuales desactivables | Preferencias / formularios | **Cerrado** (tachado en 2.5) | Ya existen los interruptores de ventanas emergentes y mensajes incrustados en Preferencias. |
| Política documental única | Toda la app (adjuntos) | **Pendiente** (2.5) | Todo adjunto debe registrarse como documento tipado con clasificación y auditoría. |
| Diccionarios de datos y estándar editorial | Documentación / toda la app | **Pendiente** (P2) | Existe `docs/05_datos/DICCIONARIO_DATOS.md`, pero falta formalizar el estándar editorial y su publicación. |
| Documentación: UML, diccionario de datos, matriz de permisos y trazabilidad | Documentación | **Pendiente** (2.5) | El documento exige incorporar estos artefactos como respaldo del Documento de Análisis. |

---

## 2. Ideas organizadas por tema (vista)

### Actores (Directorio · Actores)
- **Pendiente:** carga masiva de actores y organizaciones desde Excel (plantilla, vista previa, validación, confirmación).
- **Pendiente:** auditoría de consultas y exportaciones de datos personales (correo, DNI, celular).
- **Pendiente:** entidades orgánicas y responsables por local; alta de contactos asociados a unidades orgánicas.
- **Pendiente:** seguimiento de alias del actor.
- **Futuro (🔮):** consulta de verificación de identidad vía PIDE-RENIEC.

### Organizaciones (Directorio · Organizaciones)
- **Pendiente:** carga masiva de organizaciones desde Excel.
- **Pendiente:** contactos por entidad/oficina (tabla de instituciones ya creada; falta completar el vínculo actor–unidad orgánica).
- **Futuro (🔮):** vistas externas y subtipos especializados.

### Alertas (Alertas tempranas)
- **Futuro (🔮):** escalamiento automático de alertas sin atender (CU-30).
- **Futuro (🔮):** notificaciones multicanal por disparadores (correo, WhatsApp Business, tablero, digest).
- **Futuro (🔮):** pipeline real de recolección y extracción asistida con IA (CU-20, CU-21, CU-22, CU-35, CU-36).
- **Cerrado:** la interfaz muestra solo riesgo de escalamiento (Alto, Moderado, Bajo); la prioridad queda como dato interno.

### Casos (Casos · detalle del caso)
- **Pendiente:** matriz del caso (vista/matriz; la exportación se centralizó en `/anexos`).
- **Pendiente:** filtro de demandas por caso (hoy cubierto por el detalle del caso; falta una vista general si se requiere).
- **Cerrado:** hechos críticos (marca y filtro).
- **Cerrado:** secciones reordenables y plegables.
- **Cerrado:** posición defendida, rol y agenda con historial versionado.
- **Cerrado:** extracción asistida con IA (motor determinista real).
- **Futuro (🔮):** historial de conflictividad territorial por lugar (`historia_conflicto_territorial`).
- **Futuro (🔮):** conexión con el motor backend real de extracción asistida con IA (CT-02).

### Compromisos (Compromisos)
- **Cerrado:** catálogos administrables (verificar cobertura en `/administracion`).
- **Cerrado:** carga masiva de compromisos e hitos (verificar si existe el flujo general; el actual es de la Matriz del equipo).
- **Cerrado:** actualización de estados entre hitos y compromisos en ambos sentidos.
- **Implementado:** bandeja de validación con plazo de 24 h, indicadores con ventana temporal y tabla jerárquica, marca Priorizado.
- **Futuro (🔮):** notificaciones automáticas multicanal por disparadores (próximos a vencer, vencidos sin evidencia, hitos sin actualización).
- **Futuro (🔮):** subtipos especializados (PIP) y vistas de seguimiento para actores externos.

### Matriz de conflictividad (Matriz de conflictividad)
- **Pendiente:** importación y exportación automática de la Matriz de Conflictos (endpoint dedicado, 25 columnas estandarizadas, código de caso reimportable).
- **Cerrado:** vista propia de los 17 anexos (`/anexos`) con descarga en Excel y retiro de botones de matrices de las vistas existentes.

### Documentos y adjuntos (Documentos / toda la app)
- **Pendiente:** política documental única (todo adjunto como documento tipado, con clasificación y auditoría).
- **Futuro (🔮):** módulo independiente de Documentos (repositorio documental centralizado).

### Reportes y calidad (Reportes / exportaciones)
- **Pendiente:** estandarizar los reportes PDF.
- **Pendiente:** reportes de calidad.
- **Pendiente:** diccionarios de datos y estándar editorial.
- **Pendiente:** documentación UML, diccionario de datos, matriz de permisos y trazabilidad.

### Administración (Administración)
- **Pendiente:** auditoría de accesos y exportaciones PII.
- **Pendiente:** matriz de permisos por rol publicada y contrastada con la base.
- **Cerrado:** catálogos administrables (panel de Catálogos).

### Toda la aplicación / fases posteriores (🔮)
- **RED-RADAR PRODUCE:** puntos focales territoriales y matriz de capacidades, ciclo de instalación territorial, bandeja de señales tempranas, cinco productos oficiales, coordinación concurrente, protección de informantes, PAR, ingesta multimedios.
- **Indicadores:** Nivel 2 (analítica diagnóstica y latencia administrativa) y Nivel 3 (alerta temprana multi-fuente y modelos deterministas/híbridos); cierre de brechas con registros administrativos; trazabilidad OGTI.
- **Arquitectura de largo plazo:** grafo de conocimiento bitemporal (KAG), gobernanza de IA y HITL, separación de contratos por perfil institucional, hoja de ruta modular (Bloques A, B y C).
- **Módulos fuera de alcance v1.2:** Panorama territorial, Clima social, Reuniones, Resultados, Locales/Mapa, Documentos independiente, Argumentario Institucional, Motor backend IA (CT-02), PAR e Intervenciones, Vistas transversales por Mesas/Funciones/PRODUCE.

---

## 3. Cómo se vería cada idea en la UI

### Directorio · Actores
- **Carga masiva:** botón «Carga masiva» en la cabecera del listado. Abre un asistente de 3 pasos: (1) descargar plantilla Excel, (2) subir archivo y ver vista previa con errores, coincidencias y si la organización se crea o vincula, (3) confirmar. Las filas sin región toman la del caso.
- **Auditoría PII:** pestaña o bloque «Auditoría de accesos» en la ficha del actor y en Administración, con fecha, usuario, tipo de consulta/exportación y campos consultados.
- **Entidades orgánicas y responsables por local:** en el formulario de local, selector de entidad orgánica y botón «Nuevo contacto» que abre el alta rápida de actor vinculado a la unidad.
- **Alias:** bloque «Alias» en la ficha del actor con lista, tipo, vigencia y botón «Agregar alias».
- **PIDE-RENIEC (futuro):** botón «Verificar identidad» en el formulario del actor, deshabilitado con aviso «Requiere integración PIDE» hasta su habilitación.

### Directorio · Organizaciones
- **Carga masiva:** mismo botón y asistente que en Actores, con validación de RUC y organización existente.
- **Contactos por entidad:** panel lateral de la organización con pestañas «Datos» y «Contactos»; los contactos se agrupan por oficina/dirección.
- **Sugerencias:** desplegable bajo el campo Nombre con coincidencias del ámbito territorial.

### Alertas tempranas
- **Riesgo de escalamiento:** selector y filtro con Alto, Moderado y Bajo; sin campo de prioridad visible.
- **Escalamiento automático (futuro):** bloque «Reglas de escalamiento» en Administración/Configuración, con plazos 24/48/72 h y destinatarios.
- **Notificaciones multicanal (futuro):** preferencias de canal por usuario y plantillas de mensaje.
- **Pipeline de extracción IA (futuro):** bandeja de candidatos con confianza y procedencia, separada de la alerta formal.

### Casos · detalle del caso
- **Matriz del caso:** botón «Matriz del caso» en la cabecera del expediente (o enlace a `/anexos`), con vista de matriz y exportación Excel.
- **Hechos críticos:** chip «Solo críticos» en la línea de tiempo y badge «Crítico» en cada hecho.
- **Ayudas contextuales:** interruptores en Preferencias («Ventanas emergentes» y «Mensajes incrustados»).
- **Historial de conflictividad territorial (futuro):** pestaña «Territorio» con serie histórica por lugar.
- **Extracción IA:** botón «Extraer con IA» en la cabecera, habilitado solo con documentos; abre el flujo de selección y bandeja de revisión.

### Compromisos
- **Catálogos administrables:** enlace «Administrar catálogos» en la cabecera o en Administración → Catálogos.
- **Carga masiva:** botón «Carga masiva» en la cabecera de Compromisos; asistente con plantilla de compromisos e hitos, vista previa y validación de estados.
- **Bandeja de validación:** entrada «Validación de compromisos» en el menú; tabla con estado «Por validar · fuera de plazo» y panel para registrar el resultado.
- **Indicadores:** pestaña «Indicadores» con selector de ventana temporal y tabla jerárquica por área.
- **Notificaciones automáticas (futuro):** configuración de avisos a 7/3 días y digest.
- **Subtipos especializados (futuro):** filtro «Subtipo» y vista externa de seguimiento.

### Matriz de conflictividad
- **Importar matriz:** botón «Importar matriz» en la cabecera; subida de Excel, vista previa con las 25 columnas y confirmación.
- **Exportar matriz:** botón «Exportar matriz» que genera un Excel reimportable con código de caso.
- **17 anexos:** enlace «Ver anexos» a `/anexos`.

### Documentos y adjuntos
- **Política documental única:** en cada formulario de adjunto, el archivo se registra como documento tipado (tipo, clasificación, auditoría) en lugar de un campo aislado.
- **Módulo Documentos (futuro):** entrada de menú «Documentos» con repositorio centralizado y filtros por tipo, caso y clasificación.

### Reportes y calidad
- **Reportes PDF:** sección «Reportes» con plantillas estandarizadas por entidad y vista previa antes de descargar.
- **Calidad:** panel «Calidad de datos» con indicadores de completitud, duplicados y campos faltantes.
- **Diccionarios y estándar editorial:** enlaces «Diccionario de datos» y «Estándar editorial» en Ayuda/Administración.
- **Documentación UML/permisos/trazabilidad:** sección «Documentación» con descarga de los artefactos.

### Administración
- **Catálogos:** pestaña existente «Catálogos» con edición de etiquetas y códigos internos.
- **Auditoría PII:** pestaña «Auditoría» con filtros por usuario, fecha y tipo de acceso.
- **Matriz de permisos:** pestaña «Permisos» con la matriz rol × capacidad y su reflejo en la RLS.

### Toda la aplicación
- **Módulos fuera de alcance:** entradas del menú deshabilitadas con tooltip «Fuera del alcance v1.2» o sección «Hoja de ruta».
- **Fases posteriores:** página «Hoja de ruta» con los bloques A/B/C, RED-RADAR PRODUCE, indicadores Nivel 2/3 y KAG.
