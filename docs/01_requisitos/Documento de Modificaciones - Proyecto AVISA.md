# **DOCUMENTO DE ANÁLISIS**

## **V1.2**

**PROYECTO: AVISA – Actores, Alertas, Casos y Compromisos** **SIGLAS: AVISA \- AACC**

Oficina General de Tecnologías de Información OGTI – 2026

*Estados: E \= Elaborado por · M \= Modificado por · R \= Revisado por · A \= Aprobado por*

### **Leyenda de marcas de cambio (respecto de la versión 1.1, 30/11/2026)**

- ✅ **Mapeado correctamente en la 1.1** — el contenido ya estaba descrito en la versión 1.1 (PDF) y se conserva sin cambios de fondo. En un encabezado indica que la base de la sección ya estaba bien mapeada.

Las marcas 🔧 / ➕ / ⚠️ dentro de la sección señalan solo las diferencias.

- 🔧 **Modificación** — precisa, corrige o reemplaza una regla, pantalla o campo que la versión 1.1 ya describía.  
- ➕ **Adición** — funcionalidad, campo, pantalla o sección nueva, sin equivalente en la versión 1.1.  
- ⚠️ **Contradicción resuelta** — la versión 1.1 y el análisis técnico posterior planteaban dos comportamientos distintos para el mismo punto; se resolvió a favor de lo establecido en la versión 1.1, con el ajuste mínimo indicado en la nota correspondiente.

---

## **Tabla de contenido**

1. Introducción   
   - 1.1. Objetivo  
   - 1.2. Alcance  
   - 1.3. Referencias  
2. Solución propuesta  
   - 2.1. RF-01: Módulo de Actores y Generación de Listas de Asistencia  
   - 2.2. RF-02: Módulo de Alertas Tempranas (AT) y Flujo de Aprobación  
   - 2.3. RF-03: Módulo de Gestión de Casos y Expediente Integral  
   - 2.4. RF-05: Módulo de Compromiso (Seguimiento de Compromisos)  
   - 2.5. Requerimientos Transversales de Arquitectura y Operación  
3. Planificación y priorización de ejecución  
4. Puntos pendientes de validación  
5. Conformidad

---

## **1\. Introducción**

El presente documento detalla el análisis funcional y técnico para la implementación del Aplicativo de Vigilancia y Sistematización para la Prevención y Gestión de Conflictos Sociales (AVISA), diseñado para optimizar el registro, monitoreo preventivo, articulación territorial y seguimiento de compromisos a cargo de la Oficina de Articulación Intergubernamental y Prevención de Conflictos Sociales (OAIPCS) del Ministerio de la Producción (PRODUCE). Es elaborado de forma conjunta por la Oficina General de Tecnologías de la Información (OGTI) y la OAIPCS.

### **1.1. Objetivo**

Definir y especificar con precisión los requerimientos funcionales, las reglas de negocio, los flujos de trabajo y los componentes de interfaz necesarios para operar de manera integral los cuatro módulos principales del sistema AVISA, priorizados operativamente en: **Actores, Alertas Tempranas, Casos y Compromisos – AACC**, asegurando que la especificación funcional, la arquitectura de datos y la interfaz sean consistentes entre sí.

### **1.2. Alcance**

La implementación comprende los siguientes componentes dentro del sistema AVISA:

- 🔧 Administración centralizada del directorio de actores sociales e institucionales, con **protección de datos personales** (correo, teléfono y DNI cifrados y enmascarados según rol, auditoría de accesos y de exportaciones), selección temporal y exportación de listas de asistencia.  
- 🔧 Registro, flujo de revisión y aprobación, y difusión automatizada de Alertas Tempranas (AT), con reglas de visibilidad por rol, filtros territoriales y control del gasto en mensajería instantánea.  
- 🔧 Gestión integral de expedientes de conflictividad social (casos y espacios de diálogo/mesas), con ficha resumen, trazabilidad cronológica, vinculación de alertas, reglas de integridad referencial, anulación en cascada, reapertura, priorización e impresión.  
- 🔧➕ Registro, seguimiento y control del cumplimiento de **compromisos con hitos** vinculados a expedientes de conflictividad social y a espacios de diálogo, con cuatro estados calculados automáticamente, bandeja de validación con alerta de 24 horas, cortes mensuales, vista de indicadores y catálogos administrables.  
- ➕ Herencia territorial en cascada (región, ubicación y clasificación de información) desde el caso hacia actores, organizaciones, compromisos, hitos y alertas tempranas, con control de ediciones manuales, confirmaciones antes de sobrescribir valores y búsqueda de entidades en ventana emergente con filtros.  
- ➕ Registro y consulta ágiles: marca "Priorizado" única y transversal, sugerencias de coincidencia para evitar duplicados, alta rápida de actores/organizaciones, cargas masivas desde Excel (actores y organizaciones, compromisos, hitos y hechos), secciones del expediente reordenables, matriz del caso, hechos críticos de la línea de tiempo, ayudas contextuales desactivables, e interfaz de extracción asistida con IA desde documentos adjuntos.  
- ➕ Administración del catálogo institucional de entidades orgánicas (direcciones generales, direcciones de línea, programas nacionales y oficinas) para la asignación de responsables por local y sus contactos.  
- ➕ Trazabilidad cronológica y versionada de las posiciones defendidas, roles y agendas vigentes de actores y organizaciones en cada caso, presentada mediante acordeones interactivos en el modal de detalle.

➕ **Quedan fuera del alcance de esta entrega** las siguientes opciones del menú lateral: Panorama territorial, Clima social, Reuniones, Resultados, Documentos (como módulo independiente) y Locales/Mapa.

#### **➕ Perfiles y casos de uso generales**

El sistema reconoce los siguientes perfiles: **Sectorista OAIPCS**, **Director OAIPCS**, **Área Técnica (Punto focal)**, **Alta Dirección** y **Administrador**. Los componentes del sistema se organizan en los siguientes casos de uso generales:

- **CU-01 · Gestionar actores, organizaciones e instituciones** (Sectorista, Director OAIPCS, Administrador): registrar, buscar, vincular y mantener actores, organizaciones e instituciones en el directorio; incluye alta manual, alta rápida, importación masiva, sugerencias de coincidencia, conservación del cargo por sesión, generación de listas de asistencia, consulta enmascarada y auditoría de datos personales.  
- **CU-02 · Gestionar alertas tempranas** (Sectorista, Director OAIPCS): registrar, revisar, aprobar y atender alertas tempranas con o sin caso asignado; incluye flujo de aprobación, reglas de visibilidad, prioridad, filtros territoriales, control de mensajería y reportes.  
- **CU-03 · Gestionar casos, espacios de diálogo y expedientes** (Sectorista, Director OAIPCS): crear y mantener el expediente de un caso o espacio de diálogo (datos generales, ubicación, riesgo, clasificación, priorización); incluye secciones reordenables, impresión en el orden definido, matriz del caso, hechos críticos, extracción asistida con IA, anulación en cascada y reapertura.  
- **CU-04 · Registrar y dar seguimiento a compromisos e hitos** (Sectorista, Área Técnica, Alta Dirección): registrar compromisos desde espacios de diálogo, gestionar sus hitos y estados derivados, validar en 24 horas, calcular el cumplimiento, generar indicadores y exportar reportes.  
- **CU-05 · Cargar información masiva y asistida** (Sectorista): importar desde Excel actores y organizaciones, compromisos, hitos y hechos, con plantilla, vista previa y validación; incluye la importación de la Matriz de Conflictos y la interfaz de extracción asistida con IA.  
- **CU-06 · Consultar, filtrar, exportar y priorizar** (todos los perfiles, según permisos): consultar listados con filtros combinables (región, prioridad, estado), vistas de lista e indicadores, y exportar reportes y matrices; incluye la marca "Priorizado" unificada y el filtro por Región.  
- **CU-07 · Administrar catálogos, configuración y ayudas** (Administrador y demás usuarios para sus preferencias propias): mantener los catálogos maestros y configurar las ayudas contextuales de cada usuario; incluye la administración de códigos, el historial y el diccionario de datos.

### **1.3. Referencias**

El presente análisis se sustenta en los siguientes documentos de referencia:

- MEMORANDO Nº 00000169-2026-PRODUCE/OAIPCS  
- MEMORANDO N° 00000171-2026-PRODUCE/OAIPCS  
- Pantallas, documentación y base de datos para la estimación de alcance. Documentación relacionada a reunión 24NOV2026  
- Repositorio institucional del sistema AVISA (`github.com/diegopaucarv/avisa`) y sus artefactos técnicos: Diagramas de Casos de Uso (UML), Diccionario de Datos, Matriz de Permisos por Rol y matriz de trazabilidad con los memorandos arriba citados

---

## **2\. Solución propuesta**

A continuación se detallan los requerimientos funcionales de cada módulo según el orden de prioridad establecido, desglosados por sus acciones operativas.

### **2.1. RF-01: Módulo de Actores y Generación de Listas de Asistencia**

✅ Permite registrar, actualizar, consultar y administrar el directorio centralizado de dirigentes sociales, autoridades públicas y representantes del sector privado vinculados a los espacios de diálogo y prevención de conflictos sociales, 🔧 con protección reforzada de los datos personales (PII).

#### **✅ Listado de Actores**

Se muestra un listado con casilla de selección múltiple (individual por fila y global en cabecera), fotografía del actor, apellidos y nombres, columna Contacto, Organización / Institución (con el cargo debajo), Región, ➕ **marca "Priorizado"** (visible como indicador/badge) y submenú de acciones: Consultar (ojo), Editar (lápiz) y Anular (papelera).

Permite buscar por nombre, abreviatura o cargo en la caja de búsqueda superior, segmentar por tipo de actor mediante el desplegable "Tipo" (Todos, Actor público, Actor social, Actor privado), ➕ filtrar por **Región** (incluida la opción "Nacional", combinable con los demás filtros) y restablecer la vista con el botón "Limpiar filtros".

Incorpora en la cabecera los botones **Nuevo** (abre el formulario de registro) y **Exportar**.

Cuando el actor cuenta con un telefono y/o correo electrónico registrado, el listado muestra un icono de copiado junto al teléfono y/o la dirección para trasladarla al portapapeles con un clic; si no posee correo, muestra el texto "sin dato". 🔧 La visibilidad del correo completo en este listado se decide en función del rol autenticado (ver reglas de enmascaramiento más abajo); los roles no autorizados ven el correo enmascarado.

#### **✅ Registro y Edición de Ficha del Actor**

Al pulsar Nuevo o el icono Editar (precarga toda la información del Actor registrado), se despliega el panel lateral con las siguientes secciones:

✅ **Cabecera y trazabilidad de seguridad:** Cuando el actor no tiene imagen cargada, muestra un cuadro con sus iniciales e incorpora un botón flotante con icono de lápiz sobre la propia imagen/avatar para cargar o cambiar la fotografía directamente en la cabecera.

🔧 **Datos personales y filiación:** Comprende Nombre completo, documento de identidad (permitiendo marcar explícitamente la condición Con DNI, CE o Sin DNI), Teléfono y Correo. Ambos datos sensibles se almacenan de forma cifrada; en edición se conservan sin cambios si se dejan vacíos. El correo se descifra de forma controlada únicamente para los perfiles autorizados a verlo en claro; el resto de roles lo visualiza siempre enmascarado (`•••••••@••••••`), tanto en el listado principal como en la ficha de consulta, bajo un criterio único de visibilidad aplicado de forma consistente en toda la interfaz según el rol del usuario autenticado y el nivel de clasificación de la información.

✅ **Representatividad e institución:** Incluye Cargo, Abreviatura (de la organización) y el campo Organización / Institución, implementado como un selector desplegable con buscador por nombre o abreviatura ("Buscar organización...") que evita duplicidades de digitación e incorpora la opción **\+ Añadir nueva organización** al pie del listado. ➕ Al crear una organización nueva —desde un caso, desde un espacio de diálogo o desde el módulo de organizaciones— se pueden añadir actores nuevos o vincular actores existentes mediante una ventana emergente de búsqueda con filtros (reutilizada también en los módulos de Casos y Compromisos). La región de la organización se precarga como valor por defecto en los actores que se le vinculan, y es editable antes de guardar.

🔧 **Clasificación territorial y rol:** Presenta listas desplegables normalizadas para Tipo de actor (Actor público, Actor social, Actor privado), Función (Principal, Secundario, Tercero imparcial, No determinado), Posicionamiento (Dialogante, Legitimante, Conflictivo), Nivel de gobierno (Nacional, Regional, Local, Empresa, Sociedad Civil), y la ubicación territorial completa **Región › Provincia › Distrito**, heredada del caso o de la organización de origen cuando corresponda (ver "Herencia territorial" en 2.5) y editable por el usuario. Si el caso o la organización de origen no tiene provincia o distrito registrados, esos campos se heredan vacíos sin impedir el guardado.

✅ **Descripción del perfil:** Campo de texto libre para registrar antecedentes u observaciones relevantes del actor.

🔧 **Auditoría:** Todo registro nuevo o actualización almacena automáticamente el usuario responsable y la fecha/hora de creación y última modificación. Toda consulta o exportación de datos personales descifrados (correo, teléfono, DNI) queda registrada en la tabla de auditoría de accesos a datos personales.

➕ **Marca "Priorizado":** Indicador booleano (Sí/No) visible en listados. Se activa automáticamente cuando el actor queda vinculado a un caso, espacio de diálogo o alerta priorizada; también puede marcarse o desmarcarse manualmente por un usuario autorizado, en cuyo caso el sistema conserva la distinción entre marca automática y manual (solo las automáticas se actualizan ante cambios posteriores).

➕ **Sugerencias de coincidencia:** Al escribir el nombre de un actor o de una organización/institución, un desplegable muestra en tiempo real coincidencias textuales con registros existentes, para evitar duplicados y favorecer la reutilización de fichas ya creadas. La búsqueda se acota al ámbito territorial del caso en curso (su región, o el ámbito nacional si corresponde); al añadir actores a un espacio de diálogo o mesa ya existente, los participantes de sesiones anteriores del mismo espacio aparecen primero en las sugerencias, antes incluso de escribir.

➕ **Conservación de institución y cargo por sesión:** Al vincular un actor del directorio a un caso o espacio de diálogo, se autocompletan su Institución y cargo vigentes (editables en ese momento); el caso o espacio conserva los valores de esa sesión, de modo que cambios posteriores en el directorio no alteran el registro histórico ya guardado.

➕ **Alta rápida:** Desde cualquier formulario o ventana emergente, sin salir del flujo en curso, se puede crear un actor o una organización con datos mínimos: Nombre, Región (heredada del caso), Organización o institución (solo para actores) y Tipologías; los demás campos quedan pendientes. El registro queda marcado como "Por completar" (con filtro propio en los listados), sin que ello impida vincularlo a un caso o espacio, generar la lista de asistencia (que imprime "sin dato" en los campos faltantes) ni registrar compromisos a su nombre.

#### **✅ Consulta de Ficha del Actor**

Al seleccionar el icono Consultar (ojo) en el listado, se despliega una ventana modal de solo lectura que muestra fotografía, nombre completo, cargo, organización, datos sensibles enmascarados (DNI, Teléfono y Correo), región, nivel de identificación, descripción del perfil y etiqueta visual de posicionamiento, 🔧 con el mismo criterio de visibilidad por rol descrito arriba.

#### **✅ Eliminar / Anular / Dar de Baja Actor**

Al pulsar el icono de anulación (papelera), se despliega la ventana modal "Anular actor", que precisa que la operación es de carácter lógico: el registro deja de mostrarse en las bandejas operativas, pero conserva su trazabilidad e historial. Exige ingresar obligatoriamente un Motivo de la anulación con un mínimo de 10 caracteres para habilitar el botón Anular. *(Sin cambios respecto de la versión 1.1.)*

#### **✅ Exportar Selección y Base por Completo**

El desplegable Exportar muestra el contador de filas seleccionadas y ofrece dos alcances de descarga en tres formatos cada uno:

- **Esta selección:** JSON (Datos .json), Excel (Hoja de cálculo .xlsx) y PDF (Tabla imprimible .pdf).  
- **Base completa:** JSON (Todas las entidades .json), Excel (Una hoja por entidad .xlsx) y PDF (Respaldo imprimible .pdf).  
- ➕ **Con datos de contacto:** opción adicional que incluye teléfono, correo electrónico y DNI en la exportación. Antes de habilitar la descarga, el sistema valida los privilegios del usuario contra el catálogo de privilegios institucional, y registra cada consulta o exportación de datos personales en la tabla de auditoría correspondiente.

Estructura del reporte impreso: incluye título institucional, fecha y hora de generación, total de registros y columnas Nombre, Cargo, Tipo, Región, Activo, Abreviatura, Naturaleza, Función y Posicionamiento.

#### **✅ Lista Temporal y Generar Listado Temporal**

Al marcar una o más casillas en el listado, se habilita en la esquina inferior derecha la barra flotante con el contador activo y los botones Lista de asistencia y Enviar mensaje. La selección temporal se conserva durante la sesión al paginar o alternar entre vistas.

Al pulsar Lista de asistencia, se despliega el panel lateral "Generar lista de asistencia", donde se ingresan los datos de la convocatoria (Título de la sesión, Lugar / sede y Fecha) y se revisa la nómina elegida, permitiendo depurar participantes de forma individual (Quitar) o masiva (Eliminar seleccionados).

Al pulsar Descargar Excel, el sistema genera una hoja de cálculo formateada con el título de la sesión, lugar, fecha y las columnas: N°, Apellidos y Nombres, Cargo, DNI, Celular, Provincia, Distrito, Puerto/Caleta/Comunidad, Nombre de la Organización y Firma (en blanco para suscripción física en campo). 🔧 Las columnas DNI y Celular se completan con los datos de la ficha personal del actor cuando existen; si el actor no cuenta con ficha de datos personales, el sistema escribe el texto "sin dato" en esas celdas.

#### **➕ Carga masiva de actores y organizaciones**

Al crear o editar un caso, se puede cargar un archivo Excel con actores; cada fila incluye también los datos de la organización del actor. La plantilla se descarga con columnas obligatorias y opcionales. Antes de confirmar, el sistema muestra una vista previa que valida cada fila, indicando errores, coincidencias con registros existentes y si la organización se crea o se vincula a una existente. Las filas sin región, provincia o distrito toman por defecto los del caso. El DNI, el teléfono y el correo siguen las mismas reglas de protección de datos personales descritas arriba. Este mismo flujo de plantilla, vista previa y validación se reutiliza en las cargas masivas de compromisos, hitos y hechos (ver 2.3 y 2.4).

#### **➕ Entidades orgánicas y responsables por local**

En el formulario y flujo de creación de responsables por local, se despliegan y pueden seleccionarse las entidades orgánicas registradas en el catálogo institucional (direcciones generales, direcciones de línea, programas nacionales y oficinas), asegurando la integridad referencial con la estructura orgánica de PRODUCE. Desde la interfaz de gestión de entidades orgánicas y de responsables por local se habilita, además, la opción para añadir un nuevo contacto directamente vinculado a una entidad orgánica, reutilizando las mismas validaciones de coincidencia y de alta rápida descritas arriba, sin interrumpir el flujo en curso.

---

### **2.2. RF-02: Módulo de Alertas Tempranas (AT) y Flujo de Aprobación**

✅ Permite registrar, validar, aprobar y difundir reportes preventivos sobre eventos o escenarios de conflictividad social en curso o latentes.

#### **✅ Listado de alertas tempranas**

Muestra en la parte superior tarjetas de indicadores en tiempo real con el conteo total de Alertas, Atendidas, Pendientes y alertas Sin caso.

Se muestra un listado con casilla de selección múltiple (individual por fila y global en cabecera), código, título con icono de campana y etiquetas de ubicación/riesgo, caso vinculado, último revisor, fecha de reporte, ➕ **marca "Priorizado"**, y columna menú de acciones.

Permite buscar por código, palabra clave o sectorista, y filtrar por Riesgo, Estado, Caso (Todos / Sin caso / Vinculadas), ➕ **Distrito** (con sugerencias mientras se escribe, conectado al catálogo oficial INEI), ➕ **Región** (incluida la opción "Nacional"), Archivo (Activas) y Orden por fecha de reporte. ➕ Los filtros activos se conservan en los parámetros de la dirección (URL), de modo que un enlace directo a la vista filtrada se pueda compartir o guardar. ➕ Un enlace específico de la aplicación abre directamente el panel lateral para registrar una nueva alerta.

Incorpora en la cabecera los botones Nuevo (abre el formulario de registro) y Exportar.

#### **✅ Registro de alerta temprana**

Al pulsar Nuevo, se despliega el panel lateral con las siguientes secciones:

✅ **Datos de la alerta:** Título (texto libre), Nivel de riesgo (obligatorio) y Alcance geográfico (obligatorio).

✅ **Regla dinámica de alcance geográfico:** Si se selecciona Nacional, no solicita ubicación adicional; si se selecciona Región, despliega el selector de Región; si se selecciona Distrito, habilita el buscador de distrito y autocompleta/guarda automáticamente la Provincia correspondiente, usando el catálogo territorial oficial INEI.

✅ **Caso vinculado:** Permite mantener la alerta como "Sin caso" o vincularla mediante buscador por código o título a un expediente existente.

✅ **Situación actual:** Campo de texto libre para describir el contexto inmediato del evento.

✅ **Hechos recientes y acciones en curso:** Permite añadir múltiples hitos con fecha dd/mm/aaaa y descripción; si no se ingresa fecha, guarda solo la descripción.

✅ **Actores clave:** Permite vincular desde el directorio mediante buscador o ingresar texto libre con formato Nombre – Gremio/Institución, Cargo · Teléfono.

✅ **Demandas inmediatas:** Permite agregar demanda compuesta por descripción de Organización solicitante y Descripción de demanda.

✅ **Descripción del riesgo:** Permite detallar los riesgos o posibles escalamientos identificados.

✅ **Acciones sugeridas:** Permite consignar recomendaciones preventivas o de articulación.

✅ **Auditoría:** Todo registro nuevo o actualización almacena automáticamente el usuario responsable y la fecha/hora de creación y última modificación.

➕ **Herencia de la región:** La alerta hereda por defecto la región del caso al que se asigna (y, de forma más amplia, la ubicación completa Región › Provincia › Distrito del caso o del espacio de diálogo vinculado). Si la alerta no tiene caso ni espacio de diálogo asignado, el usuario introduce la región manualmente, y esa región queda marcada como editada a mano (no se sobrescribe ante cambios posteriores en otras entidades). Si posteriormente se cambia la alerta de caso vinculado, el sistema muestra un mensaje de confirmación informando la región resultante antes de aplicar el cambio; si la región fue editada manualmente, se conserva. Cuando se vincula o edita la alerta con una región distinta a la del caso, aparece además un aviso informativo breve que desaparece por sí solo a los 4 segundos, sin bloquear el guardado.

➕ **Prioridad y priorización automática:** La alerta recibe una Prioridad con su plazo de atención asociado en horas. Si el nivel de riesgo de la alerta es Alto, el sistema la marca automáticamente como "Priorizada" y fija además su prioridad en el valor más alto.

#### **✅ Editar alertas tempranas**

Al pulsar el icono Editar, se despliega el panel lateral con las mismas secciones del registro, precargando toda la información de la alerta registrada, mostrando la fecha de última modificación y validando campos obligatorios. Las reglas de herencia y confirmación de región descritas arriba aplican igualmente en edición.

#### **✅ Consultar alertas tempranas y Adjuntar archivo**

Al seleccionar el icono Consultar (ojo) en el listado, se presenta la ficha estructurada en 6 secciones numeradas (1. Situación actual, 2\. Hechos recientes y acciones en curso, 3\. Actores clave, 4\. Demandas inmediatas, 5\. Descripción del riesgo y 6\. Acciones sugeridas), el bloque de detalle del Caso vinculado con sus demandas asociadas, los metadatos de auditoría al pie (Estado, Modificó, Último revisor) y acceso directo a Editar la alerta.

Adjuntos de la alerta: incorpora el botón Adjuntar archivo para cargar documentos o evidencias digitales vinculadas a la alerta temprana. *(Sin cambios respecto de la versión 1.1.)*

#### **✅ Enviar alerta por mensajería instantánea**

Disponible tanto desde el menú de acciones del listado como desde el botón "Enviar por WhatsApp" en la vista de consulta. Abre la ventana modal "Enviar alerta por mensajería instantánea" con contador de caracteres y el mensaje formateado con emoticones institucionales y sintaxis de negrita/cursiva de WhatsApp (Cabecera, Fecha de emisión, Ámbito, 1\. Situación Actual, 2\. Hechos Recientes y Acciones en Curso, 3\. Actores Clave, 4\. Demandas Inmediatas, Riesgos, Acciones Sugeridas y resumen del Caso vinculado), habilitando el botón Copiar mensaje.

➕ El envío de mensajes por mensajería instantánea, así como el uso de servicios de inteligencia artificial asociados a la redacción o extracción de información, está sujeto a un control de costos institucional con topes de gasto configurables; el sistema valida el tope disponible antes de habilitar el envío.

#### **✅ Eliminar / Anular / Dar de Baja**

Al pulsar el icono de anulación (papelera), se despliega una ventana modal que especifica que la anulación es lógica (el registro deja de mostrarse en las bandejas operativas, pero conserva su historial). Exige ingresar un Motivo de la anulación con un mínimo obligatorio de 10 caracteres antes de habilitar el botón Anular.

🔧 La acción masiva "Eliminar (N)" disponible en el listado aplica esta misma anulación lógica a todas las filas seleccionadas. ➕ Toda anulación, individual o masiva, puede revertirse mediante la acción **Restaurar**, disponible sobre los registros anulados; el selector "Archivo (Activas)" del listado permite alternar entre ver únicamente los registros activos o incluir también los anulados.

#### **✅ Revisión, Aprobación y Solicitud de Modificación (Rol Director OAIPCS)**

Para alertas en estado Pendiente, el usuario con rol Director visualiza las opciones Aprobar alerta y Solicitar modificación.

🔧 **Aprobar alerta:** Abre una ventana modal indicando código, título y etapa del flujo de aprobación. Al pulsar Confirmar aprobación, cambia el estado de la alerta a Atendida.

🔧 **Solicitar modificación:** Abre una ventana modal indicando remitente (Dirección OAIPCS) y destinatario (Sectorista asignado), exigiendo detallar qué debe modificarse (hasta 500 caracteres). Al pulsar Enviar solicitud al sectorista, la alerta retorna al estado En modificación, notifica al sectorista y deja constancia en el historial; una vez subsanada, la alerta vuelve a quedar en estado Pendiente para una nueva revisión.

⚠️ *Nota de resolución:* el análisis técnico había propuesto ampliar la máquina de estados con dos estados intermedios adicionales ("En revisión" y "Revisada"). Se mantienen, por ser canon de la versión 1.1, únicamente los tres estados **Pendiente, En modificación y Atendida**; la nueva regla de visibilidad y la matriz de roles descritas abajo se incorporan sobre esos mismos tres estados, sin renombrarlos.

🔧 **Regla de visibilidad:** Ninguna alerta temprana puede publicarse ni difundirse (por mensajería instantánea u otro canal) sin la validación o aprobación expresa de la Dirección; un intento de difusión sobre una alerta no aprobada es rechazado por el sistema. ➕ La matriz de roles del sistema reconoce **9 roles** y **6 niveles de clasificación de la información (del 0 al 5\)**, que determinan en conjunto quién puede ver, aprobar o difundir cada alerta según su sensibilidad.

#### **✅ Exportar**

El desplegable Exportar muestra el contador de filas seleccionadas y ofrece dos alcances de descarga en tres formatos cada uno:

- **Esta selección:** JSON (Datos .json), Excel (Hoja de cálculo .xlsx) y PDF (Tabla imprimible .pdf).  
- **Base completa:** JSON (Todas las entidades .json), Excel (Una hoja por entidad .xlsx) y PDF (Respaldo imprimible .pdf).

🔧 Estructura del reporte impreso: incluye código, título, estado, riesgo, región, provincia, distrito, fecha de reporte, última modificación, código del caso vinculado y último revisor, con columnas dimensionadas para que ningún campo se desborde.

---

### **2.3. RF-03: Módulo de Gestión de Casos y Expediente Integral**

✅ Permite registrar, actualizar, consultar y administrar los expedientes de controversias y conflictos sociales del sector, articulando su ficha resumen, línea de tiempo, mapeo de actores, demandas, compromisos, alertas vinculadas y documentos de respaldo. 🔧 Los espacios de diálogo y las mesas se gestionan como expedientes con su propio código correlativo `MD-<año>-<NNNN>`.

#### **✅ Listado de Casos**

Permite alternar la visualización mediante los botones Tarjetas (cuadrícula con código, ubicación, título, resumen, etiqueta de nivel de riesgo, ➕ **marca "Priorizado"** y fecha de última actualización) y listado con casilla de selección múltiple por fila y en cabecera para acciones masivas.

Permite buscar por palabra clave, filtrar por Nivel de riesgo, Nivel de conflictividad, Región y Estado.

Incorpora en la cabecera los botones Nuevo (abre el formulario de alta) y Exportar.

#### **✅ Registro de caso**

Al pulsar Nuevo, se despliega el panel lateral con las siguientes secciones:

✅ **Título:** Denominación descriptiva del expediente.

✅ **Regiones (obligatorio):** Lista de selección múltiple por departamentos o casilla Nacional (exige seleccionar al menos una región o marcar Nacional para permitir el registro).

✅ **Ubicación (Distrito o lugar):** Buscador predictivo conectado al catálogo oficial INEI (requiere digitar al menos 2 letras; localidades o puertos se vinculan a su distrito correspondiente).

✅ **Subsector:** Desplegable con las opciones Sin especificar, Gestión y Prevención de Conflictos, MYPE e Industria y Pesca y Acuicultura.

🔧 **Riesgo actual:** Descripción de texto libre y Nivel (Bajo por defecto, Medio, Alto). Si el nivel de riesgo del caso es Alto, el sistema lo marca automáticamente como "Priorizado" sin modificar otros campos.

✅ **Unidad responsable:** Selector desplegable con el catálogo institucional de órganos y unidades orgánicas de PRODUCE.

✅ **Resumen ejecutivo** (texto libre) e **Inicio** (fecha dd/mm/aaaa).

✅ **Auditoría:** Todo registro nuevo o actualización almacena automáticamente el usuario responsable y la fecha/hora de creación y última modificación.

➕ **Herencia en cascada hacia actores, organizaciones y compromisos:** Al registrar o editar un caso se pueden añadir actores, organizaciones e instituciones, y compromisos (con sus hitos). La interfaz muestra por defecto que esas entidades pertenecen a la región del caso (valor por defecto en cascada; si el caso es de ámbito nacional, el valor por defecto es "Nacional"). El usuario puede cambiar la región precargada en cada entidad antes de guardar; el valor final, heredado o editado, se guarda en la base de datos. Las listas para elegir actores, organizaciones e instituciones muestran todos los registros vigentes de la región del caso (o de ámbito nacional, según corresponda). Para añadir entidades que no aparecen en la lista filtrada, una ventana emergente de búsqueda reutiliza los filtros de los listados existentes de actores, organizaciones e instituciones.

➕ **Registro de posición, rol y agenda:** Al crear un caso, o al vincular o añadir actores a uno existente, se habilitan campos específicos para capturar en ese mismo momento: (i) la posición defendida por el actor frente al conflicto o espacio de diálogo; (ii) el rol del actor dentro del caso; y (iii) la agenda de la organización vigente al momento del llenado de datos. Esa información se conserva como una "instantánea" propia del expediente del caso.

#### **✅ Editar los casos**

Al ingresar a un expediente y pulsar el icono Editar, se despliega el panel lateral con las siguientes secciones: precarga toda la información del caso registrada, mostrando la fecha de última modificación y validando campos obligatorios (mostrando aviso de validación ante datos inválidos).

🔧 **Datos generales del expediente:** Permite actualizar Título, Región, Nivel de riesgo, Estado, Nivel de conflictividad, Resumen del caso, Riesgo concreto, Temática, Subsector, Fecha de inicio, Sectorista asignado y la marca "Priorizado" (Sí/No), confirmando con Guardar cambios o Cancelar. Los criterios y roles autorizados para asignar esta marca, así como la matriz de permisos de lectura y edición según el nivel de clasificación del caso, están formalizados en la especificación de la API.

🔧 **Panel lateral de Relaciones y Análisis de Caso:** Muestra accesos con contador hacia Mapeo de actores, Línea de tiempo, Demandas, Acuerdos y compromisos, Documentos e **Historial de posiciones**, además del bloque Análisis de Caso (Canva) para vincular y guardar la URL del diseño.

✅ **Actores:** Tabla de participantes vinculados (Actor, Institución, Contacto, Tipologías y Desvincular) con botones para Vincular actor y Copiar para WhatsApp.

🔧 **Registro de hechos:** Muestra los hitos de la línea de tiempo en orden cronológico inverso con edición individual, e incorpora el botón Registrar hecho, que abre un panel lateral para ingresar Fecha del hecho (si se deja vacía asume la fecha actual), Tipo de hecho, Descripción, Evidencia (enlace o referencia) y la marca **Crítico (Sí/No)**. La marca Crítico se muestra como insignia en la línea de tiempo y en las demás vistas donde aparezca el hecho, y permite filtrar; también se incluye en la carga masiva de hechos (ver abajo).

✅ **Demandas:** Tabla de demandas con edición individual y botón Registrar demanda, que abre un panel lateral exigiendo seleccionar una Organización solicitante (tomada de las organizaciones vinculadas al caso), describir la Demanda, seleccionar obligatoriamente una Temática (el sistema rechaza demandas sin temática) y definir el Estado de atención (Pendiente, En proceso, Atendida), permitiendo además Copiar o Eliminar demanda.

✅ **Acuerdos y compromisos:** Vista consolidada de los compromisos asociados a este caso (ver detalle en 2.4).

✅ **Alertas vinculadas y Documentos:** Vistas consolidadas de las alertas tempranas y sus respectivos documentos vinculados a este caso.

✅ **Historial / Auditoría:** Registro de cambios de estado del caso (Estado, Desde, Hasta, Motivo, Usuario).

➕ **Secciones reordenables y plegables:** Las secciones de la ficha del caso (Mapeo de actores, Línea de tiempo, Demandas, Acuerdos y compromisos, Documentos e Historial de posiciones) se presentan como bloques plegables, cerrados por defecto. Junto al título de cada sección se muestra un número con la cantidad de objetos que contiene. El usuario puede reordenar las secciones; el orden elegido se guarda y se aplica a todos los casos, así como al orden de impresión del expediente (ver "Imprimir caso"). La sección "Compromisos" cuenta compromisos, no hitos: no existe una sección aparte de hitos, que solo se ven al hacer clic en cada compromiso.

➕ **Historial de posiciones defendidas:** Sección dedicada, dentro del modal de detalles del caso, al historial de posiciones defendidas tanto por los actores individuales vinculados como por sus respectivas organizaciones o instituciones. Las posiciones y agendas se modelan como un historial evolutivo versionado cronológicamente (no como un campo único que sobrescribe el valor anterior): cada vez que un actor individual o una organización modifica su postura a lo largo del ciclo de vida del conflicto, el sistema registra una nueva entrada fechada con usuario, fecha y hora de registro, conservando íntegramente las posturas previas para consulta y auditoría. Esta evolución se presenta mediante secciones clickeables y desplegables (patrón de acordeón), replicando el mismo comportamiento visual de la relación compromisos → hitos: al hacer clic sobre cada actor u organización, se despliega su secuencia cronológica de posiciones y agendas registradas.

➕ **Extracción asistida con IA:** Botón "Extraer con IA" disponible en el expediente del caso o del espacio de diálogo, habilitado solo si hay al menos un documento adjunto (sin documentos permanece deshabilitado, con un mensaje indicando el requisito). El flujo consta de: **Paso 1 – Selección**, un modal con lista de documentos adjuntos (selección múltiple) y selección de los tipos de información a proponer (actores, organizaciones, compromisos, hitos y hechos), requiriendo al menos un documento y un tipo para avanzar; **Paso 2 – Bandeja de revisión**, una tabla de propuestas agrupadas por tipo, cada fila editable con un indicador de confianza (alto, medio, bajo), un fragmento del texto de origen y un enlace al documento, con acciones Aceptar y Descartar por fila y acciones masivas "Aceptar todos", "Descartar todos" y "Aplicar seleccionados". Al aplicar, los registros se crean con los mismos flujos y validaciones del alta manual. El flujo puede cancelarse en cualquier paso. En esta entrega, la interfaz constituye un modelo visual de referencia para el flujo de extracción, con un aviso permanente que así lo indica.

#### **✅ Ver Alerta desde caso**

Desde la tabla "Alertas vinculadas" del caso, el enlace Ver alerta abre en panel lateral la ficha completa de la alerta temprana asociada en modo consulta, sin abandonar el caso. *(Sin cambios respecto de la versión 1.1.)*

#### **✅ Imprimir caso**

Botón ubicado en la cabecera del expediente que abre la vista de impresión del caso en modo consulta, con los datos completos 🔧 en el orden de secciones definido por el usuario (ver "Secciones reordenables" arriba).

⚠️ *Nota de resolución:* se mantiene, por ser canon de la versión 1.1, que esta acción entrega al usuario una vista imprimible en formato PDF del expediente; se precisa como detalle técnico que dicha vista se genera mediante la función de impresión del navegador sobre la pantalla de consulta (no hay generación de PDF en servidor), de modo que el propio usuario obtiene el PDF guardándolo desde el diálogo de impresión de su navegador.

#### **✅ Consultar detalle de casos**

Al seleccionar el icono Consultar (ojo) en el listado, se despliega una ventana modal de consulta rápida con código, fecha de última actualización, Región, Nivel de riesgo, Estado, Nivel de conflictividad, Resumen del caso, accesos directos a sus secciones (Línea de tiempo, Acuerdos, Demandas, Documentos, Actores, ➕ Historial de posiciones, Caso de análisis Canva) y el botón Abrir expediente completo.

#### **✅ Eliminar / Anular / Dar de Baja caso**

Al pulsar el icono de anulación (papelera), se despliega una ventana modal que especifica que la anulación es lógica: el registro deja de mostrarse en las bandejas operativas, pero conserva su historial. 🔧 La anulación de un caso es **en cascada**: anula también sus alertas tempranas vigentes vinculadas, su línea de tiempo (hechos), sus demandas y sus compromisos (con sus hitos), junto con sus documentos asociados. ➕ La acción **Restaurar** revierte íntegramente esa misma operación de anulación en cascada. Exige ingresar un Motivo de la anulación con un mínimo obligatorio de 10 caracteres antes de habilitar el botón Anular.

#### **🔧 Archivar caso / Reabrir caso**

Al pulsar el icono de Archivar caso, se despliega una ventana modal de confirmación. Al pulsar Confirmar, el estado del expediente cambia a Archivado, manteniéndose disponible para consulta. ➕ El caso puede volver a abrirse mediante la acción **Reabrir caso**, dentro de la máquina de estados del expediente: **Abierto → Archivado → Anulado**, con la posibilidad de retornar de Archivado a Abierto cuando corresponda.

#### **✅ Exportar**

El desplegable Exportar muestra el contador de filas seleccionadas y ofrece dos alcances de descarga en tres formatos cada uno:

- **Esta selección:** JSON (Datos .json), Excel (Hoja de cálculo .xlsx) y PDF (Tabla imprimible .pdf).  
- **Base completa:** JSON (Todas las entidades .json), Excel (Una hoja por entidad .xlsx) y PDF (Respaldo imprimible .pdf).  
- ➕ **Matriz del caso:** genera un archivo Excel con la información de las secciones del caso en formato de matriz, coherente con la plantilla institucional de la Matriz de Conflictos.

Estructura del reporte impreso: incluye título institucional, fecha y hora de generación, total de registros y las columnas: Estado, Prioridad, Nivel de conflictividad, Región, Demandas, Código, Título, Descripción y Descripción riesgo.

---

### **2.4. RF-05: Módulo de Compromiso (Seguimiento de Compromisos)**

🔧 Permite registrar, consultar, validar y dar seguimiento al cumplimiento de los compromisos asumidos en espacios de diálogo, mesas y casos vinculados, mediante un modelo de **hitos** y **cuatro estados calculados automáticamente**.

#### **🔧 Listado de compromisos**

⚠️ *Nota de resolución:* el listado deja de mostrar las columnas Fuente, Fecha y Plazo que utilizaba la ficha de compromiso de la versión 1.1, ya que esos atributos quedan reemplazados por el modelo de hitos y estados descrito más abajo en esta sección; este cambio de columnas debe confirmarse junto con OAIPCS antes de implementarse (ver sección 4).

Vista de lista lineal que muestra el conjunto de compromisos, con las columnas: **Código, Compromiso (redacción), Tipo de compromiso, Estado y Área responsable** (dirección y viceministerio). La columna Estado muestra la barra de avance de hitos y el contador de hitos vencidos. El orden por defecto muestra primero los compromisos vencidos (atrasados) y después los vigentes pendientes. Los hitos no se listan en esta tabla; al hacer clic en una fila se abre la ficha del compromiso, donde se consultan sus hitos.

🔧➕ **Navegación, franja de resumen y filtros:** pestañas Vigentes · Cumplidos · Desestimados · Todos y selector de vistas **Lista · Indicadores**. El filtro de mesas se ubica dentro de un filtro **Origen**. En la cabecera se muestra una franja de resumen (que respeta los filtros activos) con el total de Establecidos y el desglose de Vigentes (pendientes y vencidos), con barra proporcional y un botón informativo en cada métrica. Incluye búsqueda por palabra clave (sobre código y redacción) y filtros combinables por **Región, Área responsable** (viceministerio › dirección), **Tipo de compromiso, Origen** (con selector de un espacio o mesa específico) **y Temática**, además del botón "Limpiar filtros".

#### **🔧 Registrar y Editar compromisos**

El formulario de alta de compromisos se organiza en **tres bloques secuenciales**:

**Bloque 1 – Espacio de diálogo:** permite elegir un espacio existente o crear uno nuevo. Al guardar un espacio nuevo, se le asigna automáticamente un código correlativo `MD-<año>-<NNNN>`. Incluye: Nombre del espacio, Fecha de la sesión, Tipo de espacio (del que se deriva automáticamente el Origen), Caso de conflicto relacionado, Nivel de gobierno, Alcance, Lugar (Región › Provincia › Distrito) y Documento de respaldo (tipo de documento y archivo adjunto obligatorio).

**Bloque 2 – Actores participantes:** repite la estructura de vinculación del expediente del caso: Actor enlazado al directorio, Institución y cargo, Rol en el espacio, Contacto y Tipologías. Incluye los botones "Vincular actor del directorio" y "Nuevo actor".

**Bloque 3 – Compromisos asumidos:** permite añadir una o más filas con el botón "Agregar compromiso". Por cada compromiso se registran: Redacción (qué, quién y cuándo), Área responsable, Tipo de compromiso, Demanda que atiende y la marca de Brecha de género. ➕ El selector "Demanda que atiende" muestra por defecto solo las demandas del caso de conflicto elegido en el Bloque 1 (la Temática se hereda automáticamente de la demanda seleccionada).

**Comportamiento al guardar:** se crea o actualiza el espacio de diálogo. Los compromisos se crean en estado Vigente\_Pendiente, con su código correlativo (`<código del espacio>_COMP00#`). El sistema notifica automáticamente al área responsable.

> **Nota:** el campo "Naturaleza" del Bloque 3 se mantiene fuera de la implementación hasta su confirmación formal por parte de OAIPCS (ver sección 4, "Puntos pendientes de validación").

#### **🔧 Exportar**

🔧 **Formato de reporte PDF:** muestra el código legible del caso o del espacio (`CS-...` / `MD-...`), con el ancho de columnas ajustado para que el Código se vea completo, sin desbordarse. ➕ La exportación en Excel de la **Matriz Anexo 14** y del **Reporte Mensual para la Alta Dirección** se encuentra disponible dentro del menú Exportar del listado.

#### **➕ Modelo del compromiso: ciclo de vida, hitos y estados**

El **compromiso** es la unidad principal de análisis y seguimiento. Cada compromiso tiene un número variable de **hitos**: registros simples, sin plazo propio, normalmente asumidos por la misma área responsable (aunque no siempre). El sectorista OAIPCS es el único rol con permiso de escritura sobre el estado de cada hito, el cual registra luego de consultar a las áreas responsables por los canales institucionales. El estado del compromiso se calcula automáticamente a partir del estado de sus hitos, y también puede actualizarse en sentido inverso (del compromiso hacia sus hitos, ver más abajo).

**Estados del compromiso (cuatro):**

- **Vigente\_Pendiente:** el compromiso está vigente, tiene al menos un hito pendiente y ningún hito vencido. También corresponde a los compromisos recién registrados que aún no tienen hitos (en cuyo caso su avance es 0 %).  
- **Vigente\_Vencido:** el compromiso está vigente y tiene al menos un hito vencido (atrasado). Este estado prevalece sobre Vigente\_Pendiente.  
- **Cumplido:** todos los hitos del compromiso están cumplidos o desestimados, y al menos uno está cumplido.  
- **Desestimado:** todos los hitos del compromiso están desestimados. El compromiso sale de los "vigentes" y se conserva en el histórico.

**Métricas agregadas:** "Establecidos" suma Desestimados, Cumplidos y Vigentes; "Vigentes" suma Pendientes y Vencidos. Estas son métricas de las bandejas e indicadores, no estados propios del compromiso. Las pestañas de filtro del listado son: **Vigentes · Cumplidos · Desestimados · Todos**.

**Regla ordenada de cálculo del estado del compromiso** (se evalúa en este orden, deteniéndose en la primera condición que se cumple):

1. Si todos los hitos están Desestimados, el compromiso es Desestimado.  
2. Si todos los hitos están Cumplidos o Desestimados y al menos uno está Cumplido, el compromiso es Cumplido.  
3. Si al menos un hito está Vencido, el compromiso es Vigente\_Vencido.  
4. Si al menos un hito está Pendiente y ninguno está Vencido, el compromiso es Vigente\_Pendiente.  
5. Si el compromiso no tiene hitos, el estado es Vigente\_Pendiente y su avance es 0 %.

Los estados Cumplido, Desestimado y Pendiente gobiernan el cálculo del porcentaje de avance y el indicador institucional de cumplimiento, mientras que Vencido opera exclusivamente como escalamiento de alerta operativa (basta al menos un hito vencido para derivar el estado Vigente\_Vencido), sin modificar el denominador de hitos válidos en la fórmula de avance.

**Disparadores de recálculo:** el estado del compromiso se recalcula obligatoriamente cuando se crea un hito; se edita el estado de un hito; se anula un hito; se carga masivamente un hito; se confirma la actualización del compromiso hacia sus hitos; o se edita el estado de un compromiso sin hitos.

#### **➕ Gestión de hitos**

Cada hito se codifica como `<código del compromiso>_H00#` y se registra en una sola línea con cinco datos: **Texto, Área encargada, Estado, Fecha de actualización y Usuario que actualizó** (los dos últimos se registran automáticamente). El Estado puede ser **Pendiente, Vencido (atrasado), Cumplido o Desestimado**. No se piden ni se muestran otros datos del hito (como plazo o evidencia), ni en la vista del caso ni en la del compromiso; esos datos, cuando aplican, se gestionan a nivel de compromiso. Al agregar un hito, el Área encargada se llena por defecto con el área responsable del compromiso, y puede editarse en cada hito de forma individual.

El sectorista OAIPCS registra manualmente el estado de cada hito, después de consultar a las áreas responsables. Todo hito nuevo se crea por defecto con estado Pendiente, salvo cuando la carga masiva importe explícitamente otro estado válido, o cuando el estado se propague desde el compromiso (ver "Actualización en ambos sentidos" más abajo). El sistema no calcula vencimientos por plazo ni exige evidencia para marcar un hito como Cumplido.

**Fórmula de avance del compromiso:**

```
Avance (%) = (Hitos cumplidos ÷ Hitos no desestimados) × 100
```

Si el compromiso aún no tiene hitos, su avance es 0 %.

**Permisos sobre hitos:**

- **OAIPCS (Sectorista):** único rol con permiso de escritura sobre el estado de los hitos; consulta a las áreas responsables por los canales institucionales y registra manualmente el estado.  
- **Área Técnica (Punto focal):** consulta e informa; no edita el estado del hito en el sistema, responde la consulta del sectorista.  
- **Alta Dirección:** solo consulta.  
- **Administrador:** administra catálogos maestros; no edita estados de hitos.

#### **➕ Ficha del Compromiso**

**Cabecera:** muestra etiquetas con el Estado, el Área responsable y el Tipo de espacio con su código (enlace directo al expediente del espacio); debajo va el título (la Redacción del compromiso) y luego su Código.

**Metadatos y contexto:** una fila muestra el Tipo de compromiso y la Fecha de última actualización; otra fila muestra la Demanda que atiende (con enlace). Una sección plegable "Datos del espacio de diálogo", cerrada por defecto, contiene el Nivel de gobierno, el Lugar (distrito, provincia y región) y la lista de Actores involucrados con su rol, con el botón "Ver en Actores".

**Adjuntos y gestión de hitos:** el bloque Adjuntos lista el documento de respaldo y tiene el botón "Adjuntar archivo". El bloque Hitos se ve al hacer clic en el compromiso y muestra cada hito en una sola línea con Texto, Área encargada, Estado, Fecha de actualización y Usuario que actualizó, e incluye el botón "Agregar hito". El selector de estado ofrece Pendiente, Vencido, Cumplido y Desestimado. Los campos Punto focal y Brecha de género se editan solo desde el modal Editar. Las fechas se muestran con formato "9 dic 2026".

#### **➕ Vista de Indicadores**

Incluye un selector de ventana temporal (Mes, Trimestre, Año o Rango personalizado) que recalcula todos los indicadores. Presenta:

- Una tabla jerárquica de cumplimiento por área: cada viceministerio tiene su fila de subtotal, y debajo se listan sus direcciones u organismos adscritos, de mayor a menor porcentaje de cumplimiento, con columnas Pendientes, Vencidos, Cumplidos y % de cumplimiento.  
- Gráficos o cuadros con la distribución de los compromisos vigentes por Tipo de compromiso y por Temática.  
- Una opción para exportar el reporte mensual para la Alta Dirección.

#### **➕ Bandeja de validación, alertas operativas y reportes**

Cuando se registra un compromiso, el sistema notifica al área responsable, que tiene **24 horas** para responder la consulta del sectorista OAIPCS (informar el estado de sus hitos o su desestimación); el sectorista registra en el sistema el resultado de esa consulta. Si pasa el plazo sin respuesta, se activa la alerta **"Por validar · fuera de plazo"** en la bandeja del sectorista (la bandeja es una vista de seguimiento; la escritura del estado del hito permanece exclusivamente en el sectorista). El listado y la ficha muestran también las alertas visuales **"Sin hitos"** y **"Vencido"**.

Se envían recordatorios automáticos al área técnica antes del día 20 de cada mes para que informe el avance de sus hitos; el reporte consolidado para la Alta Dirección se emite cada 30 días. El indicador de cumplimiento de la ventana seleccionada se calcula con la fórmula:

```
Cumplimiento (%) = (Cumplidos en la ventana ÷ (Cumplidos en la ventana + Vigentes al cierre de la ventana)) × 100
```

(No incluye los compromisos desestimados. Se calcula por dirección, por viceministerio y en total.) Se habilita la descarga en Excel de la Matriz Anexo 14 y del Reporte Mensual para la Alta Dirección, con resumen de estados y ranking por área según la ventana temporal elegida.

#### **➕ Control de acceso por roles en Compromisos**

- **OAIPCS (Sectorista):** registra espacios de diálogo y compromisos, valida los compromisos establecidos y es el único rol con escritura sobre el estado de los hitos. Consulta a las áreas responsables por los canales institucionales.  
- **Área Técnica (Punto focal de dirección u organismo):** informa al sectorista OAIPCS el avance de sus hitos y su conformidad o desestimación; no registra estados de hito en el sistema; puede adjuntar archivos al compromiso.  
- **Alta Dirección:** consulta indicadores, tableros y reportes mensuales.  
- **Administrador:** administra los catálogos maestros del módulo; no edita estados de hitos.

#### **➕ Modelo de datos**

El esquema relacional incluye: una relación obligatoria entre el compromiso y el espacio de diálogo o mesa (código `MD-<año>-<NNNN>`); un enlace directo con la Demanda que atiende (de la que el compromiso hereda su Temática); los atributos Tipo de compromiso y Origen (Espacio de diálogo o Mesa, derivado del Tipo de espacio); y un campo de auditoría "Fecha de última actualización", calculado a partir del cambio más reciente en el compromiso, en cualquiera de sus hitos o en sus archivos adjuntos.

#### **➕ Catálogos administrables, codificación y trazabilidad**

El rol Administrador puede editar las etiquetas (sin alterar los códigos internos) de los siguientes catálogos: Tipo de compromiso, Temática, Tipo de espacio, Nivel de gobierno, Rol en el espacio, Tipologías, Tipo de documento, Prioridad de alerta y Estados del compromiso.

Se incluyen textos de ayuda en botones informativos para cada Temática, para "Espacio de diálogo" (espacio sin norma) y para "Mesa" (espacio constituido por norma), así como para las definiciones de Establecidos, Vigentes, Pendiente, Vencido, Cumplido y Desestimado. La generación automática de códigos sigue el estándar: espacio `MD-<año>-<NNNN>`, compromiso `<código del espacio>_COMP00#` e hito `<código del compromiso>_H00#`. Todo cambio de estado, hito o adjunto queda registrado en el historial, con usuario, fecha, hora y sustento. Los estados de la exportación Matriz Anexo 14 se alinean con los cuatro estados del compromiso, y el diccionario de datos documenta qué columnas son obligatorias.

#### **➕ Carga masiva de compromisos e hitos**

**Carga de compromisos:** habilita la carga desde Excel hacia un caso o espacio de diálogo elegido, con las columnas del Bloque 3 (Redacción, Área responsable, Tipo de compromiso, Demanda que atiende y Brecha de género), usando el mismo flujo de plantilla, vista previa y validación descrito en 2.1. La demanda se valida contra las demandas del caso. Los compromisos se crean en estado Vigente\_Pendiente, con su código correlativo, y se notifica al área responsable.

**Carga de hitos con sus compromisos:** una plantilla única en la que cada fila es un hito e incluye los datos de su compromiso. Si el compromiso no existe, se crea con las reglas anteriores; si ya existe, el hito se asocia a él por su código. Cada hito se carga con su Texto, Área encargada y Estado; la plantilla solo admite los estados Pendiente, Vencido, Cumplido o Desestimado (una fila con otro valor se rechaza en la vista previa). No incluye columnas de plazo, evidencia ni motivo. Si la fila no indica área, se usa el área responsable del compromiso. El sistema registra la fecha de actualización y el usuario. Después de la carga, se recalcula el estado de cada compromiso según las reglas descritas arriba.

#### **➕ Actualización de estados entre hitos y compromisos en ambos sentidos**

El sectorista OAIPCS actualiza manualmente el estado de los hitos según lo que informen las áreas responsables, y el estado del compromiso se recalcula en consecuencia. También puede actualizarse en sentido inverso: si el usuario cambia manualmente el estado de un compromiso que tiene hitos, el sistema pregunta "¿Aplicar estado a todos los hitos registrados?". Si confirma:

- Si el compromiso pasa a un estado vigente abierto (Vigente\_Vencido o Vigente\_Pendiente), el cambio se aplica únicamente a los hitos abiertos (Pendiente / Vencido), preservando intactos los hitos que ya se encontraban en estado Cumplido o Desestimado.  
- Si el compromiso pasa a Cumplido o Desestimado, la actualización aplica a todos los hitos abiertos o no desestimados, según corresponda.  
- Si no confirma, el cambio no se aplica y el compromiso conserva el estado calculado por sus hitos.  
- En un compromiso sin hitos, el estado se establece directamente.

Los hitos no se listan como sección aparte: se ven únicamente al hacer clic en cada compromiso, con los cinco datos descritos arriba y ningún otro. La sección de compromisos del caso, el listado de compromisos y el modal de detalle muestran la misma información y el mismo detalle de hitos; un cambio en una vista se refleja en las demás. Cada cambio, individual o masivo, actualiza la fecha de actualización y el usuario del hito, y queda registrado en el historial.

---

### **2.5. ➕ Requerimientos Transversales de Arquitectura y Operación**

*(Sección íntegramente nueva: agrupa reglas de negocio y de arquitectura que aplican de forma transversal a varios de los módulos descritos en 2.1 a 2.4.)*

#### **➕ Herencia territorial en cascada**

La región, la ubicación completa (Región › Provincia › Distrito, mediante el catálogo territorial oficial INEI) y el nivel de clasificación de información de un caso se heredan por defecto hacia actores, organizaciones, compromisos, hitos y alertas tempranas vinculadas. Para cada entidad que hereda región, el sistema guarda un indicador que distingue si la región es heredada o fue editada manualmente: cuando cambia la región del caso o de la organización de origen, se actualizan solo las entidades con región heredada (las editadas manualmente se conservan). Si el usuario escribe la región a mano en una alerta temprana sin caso ni espacio de diálogo, esa región se considera editada manualmente. Toda actualización o conservación de región queda registrada en el historial, con usuario, fecha y hora, valor anterior y valor nuevo.

Antes de aplicar un cambio de región que pueda sobrescribir un valor existente, se muestra un mensaje de confirmación (distinto de una alerta temprana), tanto cuando una alerta cambia de caso vinculado como cuando la carga masiva de la Matriz de Conflictos modifica la región de casos con entidades vinculadas (en este último caso, mostrando previamente un resumen de las entidades afectadas). Cuando se vincula o edita una entidad con una región distinta a la del caso, aparece un aviso informativo breve que desaparece por sí solo a los 4 segundos, sin bloquear el guardado ni requerir acción del usuario.

Los niveles de clasificación de información (0 a 5\) de un caso se heredan de la misma manera hacia sus alertas tempranas, espacios de diálogo, compromisos, hitos y archivos adjuntos, de modo que las reglas de visibilidad y de permisos de edición apliquen criterios coherentes en todo el expediente. Si la clasificación del caso sube, el sistema sube siempre la de todas las entidades vinculadas (incluso si fue modificada manualmente), salvo una excepción autorizada por la matriz de permisos vigente; las reducciones de clasificación se rigen por esa misma matriz. Dado que el volumen de actores, alertas y compromisos de un caso suele no ser elevado, esta propagación se ejecuta de forma síncrona, sin degradar la experiencia del usuario.

#### **➕ Filtro de Región en listados**

El filtro "Región" (con la opción "Nacional") está disponible, combinable con los demás filtros, en los listados de Actores, de Organizaciones e Instituciones y de Alertas Tempranas; en Alertas, complementa el filtro por Distrito. La ventana emergente de búsqueda de entidades reutiliza estos mismos filtros.

En la etapa inicial, mientras no existan registros con región, provincia o distrito asignados, las listas y filtros por ubicación aparecerán vacíos; en ese caso la interfaz muestra un mensaje indicando que no hay registros, sin tratarlo como un error, y la creación de nuevas entidades sigue disponible con normalidad.

#### **➕ Marca "Priorizado" unificada**

La marca "Priorizado" (valores Sí/No) está disponible en alertas tempranas, casos, espacios de diálogo, compromisos, actores y organizaciones e instituciones de todos los directorios, y se muestra como indicador (badge) en todas las vistas correspondientes (listados de actores y directorios, compromisos, alertas y casos), permitiendo filtrar y ordenar en cada una.

Si el nivel de riesgo de una alerta temprana, de un caso o de un espacio de diálogo es Alto, el sistema lo marca automáticamente como Priorizado (en las alertas, además, fija la prioridad en su valor más alto). En compromisos, actores y organizaciones e instituciones, la marca se activa automáticamente si la entidad está vinculada a un caso, espacio o alerta priorizada, o puede asignarse manualmente por usuarios autorizados. El sistema registra si la marca fue automática o manual, y solo actualiza las automáticas ante cambios posteriores.

#### **➕ Sugerencias de coincidencia**

Al añadir un actor, una organización o institución, un compromiso u otra entidad, un desplegable muestra mientras se escribe recomendaciones textuales de coincidencia con registros existentes, para evitar duplicados y reutilizar registros ya creados. Las sugerencias se buscan solo en el ámbito territorial del caso (su región o, si es nacional, el ámbito nacional); no se consultan registros de otras regiones. Al añadir actores a un espacio de diálogo o mesa existente, los participantes de sesiones anteriores del mismo espacio aparecen primero en las sugerencias, incluso antes de escribir.

#### **➕ Ayudas contextuales desactivables**

El sistema ofrece dos modalidades de ayuda para orientar el llenado de formularios, cada una desactivable por separado en la configuración del usuario: **ventanas emergentes** (si el usuario mantiene el cursor 1 segundo sobre una columna de las plantillas y vistas previas de carga masiva, indicando si la columna es obligatoria u opcional y qué debe contener, aplicable a todas las plantillas de carga masiva) y **mensajes incrustados** (instrucciones breves dentro de los demás formularios).

#### **➕ Importación y exportación automática de la Matriz de Conflictos**

Se habilita la carga masiva de la Matriz de Conflictos directamente desde la interfaz web, mediante un endpoint dedicado que permite ejecutarla sin pasos manuales adicionales. Se estandarizan las 25 columnas de la plantilla Excel institucional, y se incluye la columna de código de caso en la exportación de la matriz, de modo que el archivo exportado pueda volver a importarse directamente.

#### **➕ Módulos fuera de alcance y estándar documental**

Quedan fuera del alcance de esta entrega las siguientes opciones del menú lateral: Panorama territorial, Clima social, Reuniones, Resultados, Documentos (como módulo independiente) y Locales/Mapa. Se mantiene la ortografía institucional correcta (incluido el término "WhatsApp") en toda la documentación y la interfaz, se asegura que todos los párrafos descriptivos estén completos y que las fechas consignadas en el material de referencia sean consistentes entre sí.

El Documento de Análisis incorpora, como artefactos técnicos de respaldo, los Diagramas de Casos de Uso (UML), el Diccionario de Datos, la Matriz de Permisos por Rol y la matriz de trazabilidad con los Memorandos N.° 00000169 y N.° 00000171-2026-PRODUCE/OAIPCS.

---

## **3\. ➕ Planificación y priorización de ejecución**

*(Sección íntegramente nueva.)* Las modificaciones y adiciones especificadas en este documento se organizan en tres etapas, según su criticidad operativa y su dependencia técnica:

### **3.1. Prioridad P0 – Ejecución inmediata (Bloqueantes y Seguridad)**

Cumplir la norma de protección de datos personales: descifrado controlado y auditoría de las consultas y exportaciones de correo, DNI y celular. Cerrar las inconsistencias del flujo de aprobación de alertas tempranas. Poner en marcha los cuatro estados del compromiso, calculados a partir de sus hitos.

### **3.2. Prioridad P1 – Sprint 2 (Estructural y Consistencia Técnica)**

Asegurar la integridad referencial en la base de datos y la lógica de negocio (anulaciones en cascada y gestión de hitos). Automatizar la carga de la Matriz de Conflictos por API. Formalizar el documento de análisis en UML. Poner en marcha el módulo de Compromisos completo: registro desde espacios de diálogo, validación en 24 horas, cortes mensuales, control de roles y catálogos administrables. Implementar la herencia en cascada de la región hacia actores, organizaciones, compromisos, hitos y alertas, con control de ediciones manuales y confirmaciones antes de sobrescribir. Implementar la búsqueda de entidades en ventana emergente con filtros y el filtro de Región en los listados. Implementar la visualización y selección de entidades orgánicas en responsables por local y el alta de contactos asociados a unidades orgánicas. Implementar la herencia de la clasificación del caso y la marca "Priorizado" unificada. Implementar la captura de posición defendida, rol y agenda en casos, y el versionado cronológico de posiciones. Implementar las sugerencias de coincidencia con participantes anteriores, la conservación del cargo por sesión, la alta rápida y las cargas masivas desde Excel. Implementar la actualización de estados entre hitos y compromisos en ambos sentidos.

### **3.3. Prioridad P2 – Sprint 3 (Interfaz, Reportabilidad y Calidad Documental)**

Estandarizar los reportes PDF. Implementar las vistas de Lista lineal, Indicadores y Ficha del compromiso. Documentar los diccionarios de datos y el estándar editorial. Delimitar los módulos fuera de alcance. Filtrar las demandas por caso. Mostrar avisos transitorios de región en los formularios. Implementar las secciones del caso reordenables, la matriz del caso, los hechos críticos, la sección e historial de posiciones defendidas en el modal de detalle de casos (desplegada mediante acordeones interactivos), las ayudas contextuales desactivables y la interfaz de extracción asistida con IA.

---

## **4\. ➕ Puntos pendientes de validación**

*(Sección íntegramente nueva.)* Antes de pasar a desarrollo, deben verificarse o confirmarse los siguientes puntos:

- **Módulo de Compromisos:** verificar que las estructuras de datos y las vistas se ajusten a los cuatro estados del compromiso calculados desde sus hitos, considerando que los hitos no tienen plazo.  
- **Eliminación de las columnas Fuente, Fecha y Plazo del listado de compromisos:** confirmar con OAIPCS el reemplazo de estas columnas (vigentes en la versión 1.1) por el nuevo modelo de hitos y estados antes de implementar el listado definitivo.  
- **Campo "Naturaleza" en el registro de compromisos (Bloque 3):** la OAIPCS debe confirmar este campo antes de incorporarlo al formulario y al esquema de la base de datos.  
- **Tratamiento de compromisos históricos sin espacio de diálogo:** confirmar si la relación con el espacio de diálogo (`MD-<año>-<NNNN>`) puede ser nula únicamente en los registros migrados desde matrices históricas.  
- **Validación de control de calidad de la propagación inversa en compromisos:** validar en pruebas de control de calidad que el cambio manual del compromiso hacia Vigente\_Vencido o Vigente\_Pendiente preserve estrictamente los hitos en estado Cumplido y Desestimado, afectando únicamente a los hitos abiertos.

---

## **5\. ✅ Conformidad**

En señal de conformidad con el alcance funcional y técnico descrito en el presente documento, y en el marco de la normativa institucional vigente, suscriben los representantes de las áreas involucradas:

| Área | Representante | Firma |
| :---- | :---- | :---- |
| OAIPCS | Edith Bautista León |  |
| OAIPCS | Iván Enrique Ascurra Santillán |  |
| OAIPCS | Diego Mauricio Paucar Villacorta |  |
| OGTI | Dilayda Mercedes Estela Wong Villa |  |
| OGTI | Miguel Rafael Peche Puertas |  |

