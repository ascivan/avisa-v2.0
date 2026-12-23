# **DOCUMENTO DE ANÁLISIS**

## **V1.2**

**PROYECTO: AVISA – Actores, Alertas, Casos y Compromisos** **SIGLAS: AVISA \- AACC**

Oficina General de Tecnologías de Información OGTI – 2026

*Estados: E \= Elaborado por · M \= Modificado por · R \= Revisado por · A \= Aprobado por*

### **Leyenda de marcas de cambio (respecto de la versión 1.1, 30/11/2026)**

- ✅ **Mapeado correctamente en la 1.1** — el contenido ya estaba descrito en la versión 1.1 (PDF) y se conserva sin cambios de fondo. En un encabezado indica que la base de la sección ya estaba bien mapeada.

Las marcas 🔧 / ➕ / 🔮 / ⚠️ dentro de la sección señalan solo las diferencias.

- 🔧 **Modificación** — precisa, corrige o reemplaza una regla, pantalla o campo que la versión 1.1 ya describía.  
- ➕ **Adición** — funcionalidad, campo, pantalla o sección nueva, sin equivalente en la versión 1.1.  
- 🔮 **Adición futura** — funcionalidad o integración prevista para una fase posterior sobre el módulo actual, fuera del alcance de esta entrega.  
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
   - 2.6. Módulos Complementarios, Requerimientos para la RED-RADAR PRODUCE y Hoja de Ruta  
   - 2.7. Arquitectura de Indicadores por Nivel de Madurez y Cierre de Brechas de Datos  
   - 2.8. Visión Arquitectónica de Largo Plazo, Gobernanza KAG/Multi-Agente e Institucionalización  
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

~~Se muestra un listado con casilla de selección múltiple (individual por fila y global en cabecera), fotografía del actor, apellidos y nombres, columna Contacto, Organización / Institución (con el cargo debajo), Región, ➕ **marca "Priorizado"** (visible como indicador/badge) y submenú de acciones: Consultar (ojo), Editar (lápiz) y Anular (papelera).~~

~~Permite buscar por nombre, abreviatura o cargo en la caja de búsqueda superior, segmentar por tipo de actor mediante el desplegable "Tipo" (Todos, Actor público, Actor social, Actor privado), ➕ filtrar por **Región** (incluida la opción "Nacional", combinable con los demás filtros) y restablecer la vista con el botón "Limpiar filtros".~~

Incorpora en la cabecera los botones **Nuevo** (abre el formulario de registro) y **Exportar**.

~~Cuando el actor cuenta con un telefono y/o correo electrónico registrado, el listado muestra un icono de copiado junto al teléfono y/o la dirección para trasladarla al portapapeles con un clic; si no posee correo, muestra el texto "sin dato". 🔧 La visibilidad del correo completo en este listado se decide en función del rol autenticado (ver reglas de enmascaramiento más abajo); los roles no autorizados ven el correo enmascarado.~~

#### **✅ Registro y Edición de Ficha del Actor**

Al pulsar Nuevo o el icono Editar (precarga toda la información del Actor registrado), se despliega el panel lateral con las siguientes secciones:

✅ **Cabecera y trazabilidad de seguridad:** Cuando el actor no tiene imagen cargada, muestra un cuadro con sus iniciales e incorpora un botón flotante con icono de lápiz sobre la propia imagen/avatar para cargar o cambiar la fotografía directamente en la cabecera.

~~🔧 **Datos personales y filiación:** Comprende Nombre completo, teléfono, correo electrónico y una escala graduada de 5 niveles de identificación del actor (reemplazando la distinción simple Con DNI / CE / Sin DNI): (1) IDENTIFICADO\_DNI (persona plenamente identificada con DNI); (2) IDENTIFICADO\_OTRO\_DOC (documento alterno como CE, pasaporte o RUC); (3) IDENTIFICADO\_SIN\_DOC (nombre confirmado por 2 o más fuentes sin documento); (4) SEUDONIMO (alias o cargo, cuya identidad no se registra a propósito); y (5) COLECTIVO\_ANONIMO (grupo sin individuos registrables). Se aplican cuatro reglas obligatorias: (i) Anclaje obligatorio: todo actor de nivel 4 o 5 debe quedar vinculado a un caso o a una organización, sin quedar suelto; (ii) Promoción sin pérdida: identificar posteriormente a un actor de nivel 3, 4 o 5 eleva su nivel conservando el mismo identificador único (actor\_uid), preservando posiciones, relaciones y citas; (iii) Sin reidentificación automática: la IA no intenta identificar actores de nivel 4 o 5 ni cruzarlos con registros personales, asociándolos solo a un alias u organización ya existentes; y (iv) Exposición mínima: para roles externos o de menor confianza, los actores de nivel 4 o 5 se muestran únicamente como agregado (p. ej., 'Colectivo no identificado — caleta X'), sin ubicación fina. Los datos sensibles (DNI/documento, teléfono y correo) se almacenan de forma cifrada; en edición se conservan sin cambios si se dejan vacíos. El correo se descifra de forma controlada únicamente para los perfiles autorizados a verlo en claro; el resto de roles lo visualiza siempre enmascarado (`•••••••@••••••`), tanto en el listado principal como en la ficha de consulta, bajo un criterio único de visibilidad aplicado de forma consistente en toda la interfaz según el rol del usuario autenticado y el nivel de clasificación de la información.~~

➕ **Seguimiento de alias:** Permite registrar múltiples alias asociados a un mismo actor (texto del alias, tipo de alias —apodo, cargo, código ANI u otro— y fechas de vigencia), de modo que las distintas denominaciones utilizadas por diferentes fuentes se tracen históricamente sin sobrescribir la identidad principal del actor.

✅ **Representatividad e institución:** Incluye Cargo, Abreviatura (de la organización) y el campo Organización / Institución, implementado como un selector desplegable con buscador por nombre o abreviatura ("Buscar organización...") que evita duplicidades de digitación e incorpora la opción **\+ Añadir nueva organización** al pie del listado. ➕ Al crear una organización nueva —desde un caso, desde un espacio de diálogo o desde el módulo de organizaciones— se pueden añadir actores nuevos o vincular actores existentes mediante una ventana emergente de búsqueda con filtros (reutilizada también en los módulos de Casos y Compromisos). La región de la organización se precarga como valor por defecto en los actores que se le vinculan, y es editable antes de guardar.

~~🔧 **Clasificación territorial y rol:** Presenta listas desplegables normalizadas para Tipo de actor (Actor público, Actor social, Actor privado), Función (Principal, Secundario, Tercero imparcial, No determinado), Posicionamiento (Dialogante, Legitimante, Conflictivo), Nivel de gobierno (Nacional, Regional, Local, Empresa, Sociedad Civil), y la ubicación territorial completa **Región › Provincia › Distrito**, heredada del caso o de la organización de origen cuando corresponda (ver "Herencia territorial" en 2.5) y editable por el usuario. Si el caso o la organización de origen no tiene provincia o distrito registrados, esos campos se heredan vacíos sin impedir el guardado.~~

✅ **Descripción del perfil:** Campo de texto libre para registrar antecedentes u observaciones relevantes del actor.

🔧 **Auditoría:** Todo registro nuevo o actualización almacena automáticamente el usuario responsable y la fecha/hora de creación y última modificación. Toda consulta o exportación de datos personales descifrados (correo, teléfono, DNI) queda registrada en la tabla de auditoría de accesos a datos personales.

~~➕ **Marca "Priorizado":** Indicador booleano (Sí/No) visible en listados. Se activa automáticamente cuando el actor queda vinculado a un caso, espacio de diálogo o alerta priorizada; también puede marcarse o desmarcarse manualmente por un usuario autorizado, en cuyo caso el sistema conserva la distinción entre marca automática y manual (solo las automáticas se actualizan ante cambios posteriores).~~

~~➕ **Sugerencias de coincidencia:** Al escribir el nombre de un actor o de una organización/institución, un desplegable muestra en tiempo real coincidencias textuales con registros existentes, para evitar duplicados y favorecer la reutilización de fichas ya creadas. La búsqueda se acota al ámbito territorial del caso en curso (su región, o el ámbito nacional si corresponde); al añadir actores a un espacio de diálogo o mesa ya existente, los participantes de sesiones anteriores del mismo espacio aparecen primero en las sugerencias, antes incluso de escribir.~~

~~➕ **Conservación de institución y cargo por sesión:** Al vincular un actor del directorio a un caso o espacio de diálogo, se autocompletan su Institución y cargo vigentes (editables en ese momento); el caso o espacio conserva los valores de esa sesión, de modo que cambios posteriores en el directorio no alteran el registro histórico ya guardado.~~

~~➕ **Alta rápida:** Desde cualquier formulario o ventana emergente, sin salir del flujo en curso, se puede crear un actor o una organización con datos mínimos: Nombre, Región (heredada del caso), Organización o institución (solo para actores) y Tipologías; los demás campos quedan pendientes. El registro queda marcado como "Por completar" (con filtro propio en los listados), sin que ello impida vincularlo a un caso o espacio, generar la lista de asistencia (que imprime "sin dato" en los campos faltantes) ni registrar compromisos a su nombre.~~

#### **✅ Consulta de Ficha del Actor**

~~Al seleccionar el icono Consultar (ojo) en el listado, se despliega una ventana modal de solo lectura que muestra fotografía, nombre completo, cargo, organización, datos sensibles enmascarados (DNI, Teléfono y Correo), región, nivel de identificación, descripción del perfil y etiqueta visual de posicionamiento, 🔧 con el mismo criterio de visibilidad por rol descrito arriba.~~

#### **✅ Eliminar / Anular / Dar de Baja Actor**

Al pulsar el icono de anulación (papelera), se despliega la ventana modal "Anular actor", que precisa que la operación es de carácter lógico: el registro deja de mostrarse en las bandejas operativas, pero conserva su trazabilidad e historial. Exige ingresar obligatoriamente un Motivo de la anulación con un mínimo de 10 caracteres para habilitar el botón Anular. *(Sin cambios respecto de la versión 1.1.)*

#### ~~**➕ Fusionar actores duplicados**~~

~~Permite consolidar registros duplicados de un mismo actor que no hayan sido detectados durante el alta mediante las sugerencias de coincidencia (acción reservada a la Dirección de la OAIPCS). La fusión absorbe el registro duplicado hacia el registro sobreviviente manteniendo auditoría y trazabilidad completa (actor absorbido, actor sobreviviente, usuario responsable, fecha/hora y motivo de la fusión), conservando sus posiciones, relaciones e historial previo.~~

#### **✅ Exportar Selección y Base por Completo**

El desplegable Exportar muestra el contador de filas seleccionadas y ofrece dos alcances de descarga en tres formatos cada uno:

- **Esta selección:** JSON (Datos .json), Excel (Hoja de cálculo .xlsx) y PDF (Tabla imprimible .pdf).  
- **Base completa:** JSON (Todas las entidades .json), Excel (Una hoja por entidad .xlsx) y PDF (Respaldo imprimible .pdf).  
- ~~➕ **Con datos de contacto:** opción adicional que incluye teléfono, correo electrónico y DNI en la exportación. Antes de habilitar la descarga, el sistema valida los privilegios del usuario contra el catálogo de privilegios institucional, y registra cada consulta o exportación de datos personales en la tabla de auditoría correspondiente.~~

Estructura del reporte impreso: incluye título institucional, fecha y hora de generación, total de registros y columnas Nombre, Cargo, Tipo, Región, Activo, Abreviatura, Naturaleza, Función y Posicionamiento.

#### **✅ Lista Temporal y Generar Listado Temporal**

~~Al marcar una o más casillas en el listado, se habilita en la esquina inferior derecha la barra flotante con el contador activo y los botones Lista de asistencia y Enviar mensaje. La selección temporal se conserva durante la sesión al paginar o alternar entre vistas.~~

Al pulsar Lista de asistencia, se despliega el panel lateral "Generar lista de asistencia", donde se ingresan los datos de la convocatoria (Título de la sesión, Lugar / sede y Fecha) y se revisa la nómina elegida, permitiendo depurar participantes de forma individual (Quitar) o masiva (Eliminar seleccionados).

~~Al pulsar Descargar Excel, el sistema genera una hoja de cálculo formateada con el título de la sesión, lugar, fecha y las columnas: N°, Apellidos y Nombres, Cargo, DNI, Celular, Provincia, Distrito, Puerto/Caleta/Comunidad, Nombre de la Organización y Firma (en blanco para suscripción física en campo). 🔧 Las columnas DNI y Celular se completan con los datos de la ficha personal del actor cuando existen; si el actor no cuenta con ficha de datos personales, el sistema escribe el texto "sin dato" en esas celdas.~~

➕ **Historial de asistencia por actor:** Cada lista de asistencia generada se persiste en base de datos como un documento tipado vinculado a un registro de lista con los datos del evento (título de la sesión, lugar/sede y fecha) y a los actores incluidos en la nómina mediante una relación muchos a muchos con trazabilidad de auditoría, permitiendo consultar desde la ficha del actor todos los eventos a los que asistió.

#### **➕ Carga masiva de actores y organizaciones**

Al crear o editar un caso, se puede cargar un archivo Excel con actores; cada fila incluye también los datos de la organización del actor. La plantilla se descarga con columnas obligatorias y opcionales. Antes de confirmar, el sistema muestra una vista previa que valida cada fila, indicando errores, coincidencias con registros existentes y si la organización se crea o se vincula a una existente. Las filas sin región, provincia o distrito toman por defecto los del caso. El DNI, el teléfono y el correo siguen las mismas reglas de protección de datos personales descritas arriba. Este mismo flujo de plantilla, vista previa y validación se reutiliza en las cargas masivas de compromisos, hitos y hechos (ver 2.3 y 2.4).

#### **➕ Entidades orgánicas y responsables por local**

En el formulario y flujo de creación de responsables por local, se despliegan y pueden seleccionarse las entidades orgánicas registradas en el catálogo institucional (direcciones generales, direcciones de línea, programas nacionales y oficinas), asegurando la integridad referencial con la estructura orgánica de PRODUCE. Desde la interfaz de gestión de entidades orgánicas y de responsables por local se habilita, además, la opción para añadir un nuevo contacto directamente vinculado a una entidad orgánica, reutilizando las mismas validaciones de coincidencia y de alta rápida descritas arriba, sin interrumpir el flujo en curso.

#### **🔮 Consulta de verificación de identidad vía PIDE-RENIEC**

Habilita la consulta en línea al servicio PIDE-RENIEC para verificar datos de identidad durante el registro o actualización de actores. Esta operación requiere un privilegio nominado y auditado específico (distinto del permiso ordinario de registro de actores), dejando registro de auditoría de cada consulta efectuada, y queda prevista para una fase posterior condicionada a la habilitación de la integración externa con PIDE.

---

### **2.2. RF-02: Módulo de Alertas Tempranas (AT) y Flujo de Aprobación**

✅ Permite registrar, validar, aprobar y difundir reportes preventivos sobre eventos o escenarios de conflictividad social en curso o latentes.

#### **✅ Listado de alertas tempranas**

Muestra en la parte superior tarjetas de indicadores en tiempo real con el conteo total de Alertas, Atendidas, Pendientes y alertas Sin caso.

~~Se muestra un listado con casilla de selección múltiple (individual por fila y global en cabecera), código, título con icono de campana y etiquetas de ubicación/riesgo, caso vinculado, último revisor, fecha de reporte, ➕ **marca "Priorizado"**, y columna menú de acciones.~~

~~Permite buscar por código, palabra clave o sectorista, y filtrar por Riesgo, Estado, Caso (Todos / Sin caso / Vinculadas), ➕ **Distrito** (con sugerencias mientras se escribe, conectado al catálogo oficial INEI), ➕ **Región** (incluida la opción "Nacional"), Archivo (Activas) y Orden por fecha de reporte. ➕ Los filtros activos se conservan en los parámetros de la dirección (URL), de modo que un enlace directo a la vista filtrada se pueda compartir o guardar. ➕ Un enlace específico de la aplicación abre directamente el panel lateral para registrar una nueva alerta.~~

Incorpora en la cabecera los botones Nuevo (abre el formulario de registro) y Exportar.

**Riesgo de escalamiento:** la interfaz de alertas muestra únicamente el **riesgo de escalamiento** con los valores **Alto, Moderado y Bajo** (el valor `Medio` de la base se rotula «Moderado»). El catálogo interno de prioridad de la alerta no se muestra en la interfaz.

#### **✅ Registro de alerta temprana**

Al pulsar Nuevo, se despliega el panel lateral con las siguientes secciones:

✅ **Datos de la alerta:** Título (texto libre), **Riesgo de escalamiento** (obligatorio: Alto, Moderado, Bajo) y Alcance geográfico (obligatorio).

✅ **Regla dinámica de alcance geográfico:** Si se selecciona Nacional, no solicita ubicación adicional; si se selecciona Región, despliega el selector de Región; si se selecciona Distrito, habilita el buscador de distrito y autocompleta/guarda automáticamente la Provincia correspondiente, usando el catálogo territorial oficial INEI.

✅ **Caso vinculado:** Permite mantener la alerta como "Sin caso" o vincularla mediante buscador por código o título a un expediente existente.

✅ **Situación actual:** Campo de texto libre para describir el contexto inmediato del evento.

✅ **Hechos recientes y acciones en curso:** Permite añadir múltiples hitos con fecha dd/mm/aaaa y descripción; si no se ingresa fecha, guarda solo la descripción.

✅ **Actores clave:** Permite vincular desde el directorio mediante buscador o ingresar texto libre con formato Nombre – Gremio/Institución, Cargo · Teléfono.

✅ **Demandas inmediatas:** Permite agregar demanda compuesta por descripción de Organización solicitante y Descripción de demanda.

✅ **Descripción del riesgo:** Permite detallar los riesgos o posibles escalamientos identificados.

✅ **Acciones sugeridas:** Permite consignar recomendaciones preventivas o de articulación.

✅ **Auditoría:** Todo registro nuevo o actualización almacena automáticamente el usuario responsable y la fecha/hora de creación y última modificación.

~~➕ **Herencia de la región:** La alerta hereda por defecto la región del caso al que se asigna (y, de forma más amplia, la ubicación completa Región › Provincia › Distrito del caso o del espacio de diálogo vinculado). Si la alerta no tiene caso ni espacio de diálogo asignado, el usuario introduce la región manualmente, y esa región queda marcada como editada a mano (no se sobrescribe ante cambios posteriores en otras entidades). Si posteriormente se cambia la alerta de caso vinculado, el sistema muestra un mensaje de confirmación informando la región resultante antes de aplicar el cambio; si la región fue editada manualmente, se conserva. Cuando se vincula o edita la alerta con una región distinta a la del caso, aparece además un aviso informativo breve que desaparece por sí solo a los 4 segundos, sin bloquear el guardado.~~

~~**🔧 Prioridad, matriz de gravedad-destinatarios y priorización automática:** El catálogo de Prioridad de alerta se estructura en cuatro filas: tres niveles de gravedad con plazo de atención —(1) Crítica (≤ 24 h, destinatario: Ministro), (2) Alta (24–48 h, destinatario: Ministro, con Viceministros y Secretaría General en copia) y (3) Media (≤ 72 h, destinatarios: Viceministros, Secretaría General y jefaturas de gabinete)— más una cuarta fila sin plazo denominada Seguimiento (que no constituye un grado de gravedad). Se consideran alertas graves los niveles 1 (Crítica) y 2 (Alta). La aprobación de la Dirección OAIPCS se exige en todos los niveles con plazo: el nivel de gravedad determina a quién se notifica, no quién autoriza. Si el nivel de riesgo de la alerta es Alto, el sistema la marca automáticamente como 'Priorizada' y fija su prioridad en el nivel más alto (1 Crítica).~~

#### **✅ Editar alertas tempranas**

Al pulsar el icono Editar, se despliega el panel lateral con las mismas secciones del registro, precargando toda la información de la alerta registrada, mostrando la fecha de última modificación y validando campos obligatorios. Las reglas de herencia y confirmación de región descritas arriba aplican igualmente en edición.

#### **✅ Consultar alertas tempranas y Adjuntar archivo**

Al seleccionar el icono Consultar (ojo) en el listado, se presenta la ficha estructurada en 6 secciones numeradas (1. Situación actual, 2\. Hechos recientes y acciones en curso, 3\. Actores clave, 4\. Demandas inmediatas, 5\. Descripción del riesgo y 6\. Acciones sugeridas), el bloque de detalle del Caso vinculado con sus demandas asociadas, los metadatos de auditoría al pie (Estado, Modificó, Último revisor) y acceso directo a Editar la alerta.

Adjuntos de la alerta: incorpora el botón Adjuntar archivo para cargar documentos o evidencias digitales vinculadas a la alerta temprana. *(Sin cambios respecto de la versión 1.1.)* ➕ **Política documental única:** Todo archivo o evidencia adjunta a una alerta temprana se registra como un documento tipado dentro del modelo documental institucional (y no como un campo de archivo aislado), aplicando las mismas reglas de clasificación de información y trazabilidad de auditoría.

#### **✅ Enviar alerta por mensajería instantánea**

Disponible tanto desde el menú de acciones del listado como desde el botón "Enviar por WhatsApp" en la vista de consulta. Abre la ventana modal "Enviar alerta por mensajería instantánea" con contador de caracteres y el mensaje formateado con emoticones institucionales y sintaxis de negrita/cursiva de WhatsApp (Cabecera, Fecha de emisión, Ámbito, 1\. Situación Actual, 2\. Hechos Recientes y Acciones en Curso, 3\. Actores Clave, 4\. Demandas Inmediatas, Riesgos, Acciones Sugeridas y resumen del Caso vinculado), habilitando el botón Copiar mensaje.

~~➕ El envío de mensajes por mensajería instantánea, así como el uso de servicios de inteligencia artificial asociados a la redacción o extracción de información, está sujeto a un control de costos institucional con topes de gasto configurables; el sistema valida el tope disponible antes de habilitar el envío.~~

#### **✅ Eliminar / Anular / Dar de Baja**

Al pulsar el icono de anulación (papelera), se despliega una ventana modal que especifica que la anulación es lógica (el registro deja de mostrarse en las bandejas operativas, pero conserva su historial). Exige ingresar un Motivo de la anulación con un mínimo obligatorio de 10 caracteres antes de habilitar el botón Anular.

~~🔧 La acción masiva "Eliminar (N)" disponible en el listado aplica esta misma anulación lógica a todas las filas seleccionadas. ➕ Toda anulación, individual o masiva, puede revertirse mediante la acción **Restaurar**, disponible sobre los registros anulados; el selector "Archivo (Activas)" del listado permite alternar entre ver únicamente los registros activos o incluir también los anulados.~~

#### **✅ Revisión, Aprobación y Solicitud de Modificación (Rol Director OAIPCS)**

Para alertas en estado Pendiente, el usuario con rol Director visualiza las opciones Aprobar alerta y Solicitar modificación.

🔧 **Aprobar alerta:** Abre una ventana modal indicando código, título y etapa del flujo de aprobación. Al pulsar Confirmar aprobación, cambia el estado de la alerta a Atendida.

🔧 **Solicitar modificación:** Abre una ventana modal indicando remitente (Dirección OAIPCS) y destinatario (Sectorista asignado), exigiendo detallar qué debe modificarse (hasta 500 caracteres). Al pulsar Enviar solicitud al sectorista, la alerta retorna al estado En modificación, notifica al sectorista y deja constancia en el historial; una vez subsanada, la alerta vuelve a quedar en estado Pendiente para una nueva revisión.

⚠️ *Nota de resolución:* el análisis técnico había propuesto ampliar la máquina de estados con dos estados intermedios adicionales ("En revisión" y "Revisada"). Se mantienen, por ser canon de la versión 1.1, únicamente los tres estados **Pendiente, En modificación y Atendida**; la nueva regla de visibilidad y la matriz de roles descritas abajo se incorporan sobre esos mismos tres estados, sin renombrarlos.

~~🔧 **Regla de visibilidad:** Ninguna alerta temprana puede publicarse ni difundirse (por mensajería instantánea u otro canal) sin la validación o aprobación expresa de la Dirección; un intento de difusión sobre una alerta no aprobada es rechazado por el sistema. ➕ La matriz de roles del sistema reconoce **9 roles** y **6 niveles de clasificación de la información (del 0 al 5\)**, que determinan en conjunto quién puede ver, aprobar o difundir cada alerta según su sensibilidad.~~

#### **✅ Exportar**

El desplegable Exportar muestra el contador de filas seleccionadas y ofrece dos alcances de descarga en tres formatos cada uno:

- **Esta selección:** JSON (Datos .json), Excel (Hoja de cálculo .xlsx) y PDF (Tabla imprimible .pdf).  
- **Base completa:** JSON (Todas las entidades .json), Excel (Una hoja por entidad .xlsx) y PDF (Respaldo imprimible .pdf).

~~🔧 Estructura del reporte impreso: incluye código, título, estado, riesgo, región, provincia, distrito, fecha de reporte, última modificación, código del caso vinculado y último revisor, con columnas dimensionadas para que ningún campo se desborde.~~

#### **🔮 Evolución futura del módulo de Alertas Tempranas (Fases posteriores)**

Se prevén las siguientes capacidades para fases posteriores sobre el módulo de Alertas Tempranas, fuera del alcance de esta entrega:

- **Escalamiento automático de alertas sin atender (CU-30):** Procesos automáticos programados para notificar vencimientos y escalar alertas tempranas que permanezcan sin atención dentro de su plazo establecido (≤ 24 h, 24–48 h o ≤ 72 h).  
- **Notificaciones multicanal basadas en disparadores:** Envío automático de alertas y resúmenes (digest diario/semanal) activados por eventos en base de datos (p. ej., cambio de una alerta a Crítica inmediata) mediante canales integrados (correo electrónico, WhatsApp Business y notificaciones en tablero).  
- **Pipeline real de recolección y extracción asistida con IA (CU-20, CU-21, CU-22, CU-35, CU-36):** Motor de procesamiento documental que reemplazará al modelo visual de referencia, permitiendo recolectar fuentes de lista blanca, procesar documentos, sincronizar bajo demanda con Gemini y mensajes de WhatsApp, y proponer candidatos con nivel de confianza y procedencia trazable. Reglas obligatorias de control: ningún candidato se publica sin revisión y validación humana previa, y la sincronización bajo demanda queda sujeta a límites de tasa (rate limit) por usuario.

---

### **2.3. RF-03: Módulo de Gestión de Casos y Expediente Integral**

✅ Permite registrar, actualizar, consultar y administrar los expedientes de controversias y conflictos sociales del sector, articulando su ficha resumen, línea de tiempo, mapeo de actores, demandas, compromisos, alertas vinculadas y documentos de respaldo. 🔧 Los espacios de diálogo y las mesas se gestionan como expedientes con su propio código correlativo `MD-<año>-<NNNN>`.

#### **✅ Listado de Casos**

~~Permite alternar la visualización mediante los botones Tarjetas (cuadrícula con código, ubicación, título, resumen, etiqueta de nivel de riesgo, ➕ **marca "Priorizado"** y fecha de última actualización) y listado con casilla de selección múltiple por fila y en cabecera para acciones masivas.~~

Permite buscar por palabra clave, filtrar por Nivel de riesgo, Nivel de conflictividad, Región y Estado.

Incorpora en la cabecera los botones Nuevo (abre el formulario de alta) y Exportar.

#### **✅ Registro de caso**

Al pulsar Nuevo, se despliega el panel lateral con las siguientes secciones:

✅ **Título:** Denominación descriptiva del expediente.

✅ **Regiones (obligatorio):** Lista de selección múltiple por departamentos o casilla Nacional (exige seleccionar al menos una región o marcar Nacional para permitir el registro).

✅ **Ubicación (Distrito o lugar):** Buscador predictivo conectado al catálogo oficial INEI (requiere digitar al menos 2 letras; localidades o puertos se vinculan a su distrito correspondiente).

✅ **Subsector:** Desplegable con las opciones Sin especificar, Gestión y Prevención de Conflictos, MYPE e Industria y Pesca y Acuicultura.

~~🔧 **Riesgo actual:** Descripción de texto libre y Nivel (Bajo por defecto, Medio, Alto). Si el nivel de riesgo del caso es Alto, el sistema lo marca automáticamente como "Priorizado" sin modificar otros campos.~~

✅ **Unidad responsable:** Selector desplegable con el catálogo institucional de órganos y unidades orgánicas de PRODUCE.

✅ **Resumen ejecutivo** (texto libre) e **Inicio** (fecha dd/mm/aaaa).

✅ **Auditoría:** Todo registro nuevo o actualización almacena automáticamente el usuario responsable y la fecha/hora de creación y última modificación.

~~➕ **Herencia en cascada hacia actores, organizaciones y compromisos:** Al registrar o editar un caso se pueden añadir actores, organizaciones e instituciones, y compromisos (con sus hitos). La interfaz muestra por defecto que esas entidades pertenecen a la región del caso (valor por defecto en cascada; si el caso es de ámbito nacional, el valor por defecto es "Nacional"). El usuario puede cambiar la región precargada en cada entidad antes de guardar; el valor final, heredado o editado, se guarda en la base de datos. Las listas para elegir actores, organizaciones e instituciones muestran todos los registros vigentes de la región del caso (o de ámbito nacional, según corresponda). Para añadir entidades que no aparecen en la lista filtrada, una ventana emergente de búsqueda reutiliza los filtros de los listados existentes de actores, organizaciones e instituciones.~~

~~➕ **Registro de posición, rol y agenda:** Al crear un caso, o al vincular o añadir actores a uno existente, se habilitan campos específicos para capturar en ese mismo momento: (i) la posición defendida por el actor frente al conflicto o espacio de diálogo; (ii) el rol del actor dentro del caso; y (iii) la agenda de la organización vigente al momento del llenado de datos. Esa información se conserva como una "instantánea" propia del expediente del caso.~~

#### **✅ Editar los casos**

Al ingresar a un expediente y pulsar el icono Editar, se despliega el panel lateral con las siguientes secciones: precarga toda la información del caso registrada, mostrando la fecha de última modificación y validando campos obligatorios (mostrando aviso de validación ante datos inválidos).

🔧 **Datos generales del expediente:** Permite actualizar Título, Región, Nivel de riesgo, Estado, Nivel de conflictividad, Resumen del caso, Riesgo concreto, Temática, Subsector, Fecha de inicio, Sectorista asignado y la marca "Priorizado" (Sí/No), confirmando con Guardar cambios o Cancelar. Los criterios y roles autorizados para asignar esta marca, así como la matriz de permisos de lectura y edición según el nivel de clasificación del caso, están formalizados en la especificación de la API.

~~🔧 **Panel lateral de Relaciones y Análisis de Caso:** Muestra accesos con contador hacia Mapeo de actores, Línea de tiempo, Demandas, Acuerdos y compromisos, Documentos e **Historial de posiciones**, además del bloque Análisis de Caso (Canva) para vincular y guardar la URL del diseño.~~

✅ **Actores:** Tabla de participantes vinculados (Actor, Institución, Contacto, Tipologías y Desvincular) con botones para Vincular actor y Copiar para WhatsApp.

~~🔧 **Registro de hechos:** Muestra los hitos de la línea de tiempo en orden cronológico inverso con edición individual, e incorpora el botón Registrar hecho, que abre un panel lateral para ingresar Fecha del hecho (si se deja vacía asume la fecha actual), Tipo de hecho, Descripción, Evidencia (enlace o referencia) y la marca **Crítico (Sí/No)**. La marca Crítico se muestra como insignia en la línea de tiempo y en las demás vistas donde aparezca el hecho, y permite filtrar; también se incluye en la carga masiva de hechos (ver abajo).~~

✅ **Demandas:** Tabla de demandas con edición individual y botón Registrar demanda, que abre un panel lateral exigiendo seleccionar una Organización solicitante (tomada de las organizaciones vinculadas al caso), describir la Demanda, seleccionar obligatoriamente una Temática (el sistema rechaza demandas sin temática) y definir el Estado de atención (Pendiente, En proceso, Atendida), permitiendo además Copiar o Eliminar demanda.

✅ **Acuerdos y compromisos:** Vista consolidada de los compromisos asociados a este caso (ver detalle en 2.4).

**✅ Alertas vinculadas y Documentos:** Vistas consolidadas de las alertas tempranas y sus respectivos documentos vinculados a este caso. **➕ Política documental única:** Todo documento o evidencia adjunta a un expediente de caso o espacio de diálogo se registra como un documento tipado dentro del modelo documental institucional (y no como un campo de archivo aislado), heredando el nivel de clasificación del expediente y su trazabilidad de auditoría.

✅ **Historial / Auditoría:** Registro de cambios de estado del caso (Estado, Desde, Hasta, Motivo, Usuario).

~~➕ **Secciones reordenables y plegables:** Las secciones de la ficha del caso (Mapeo de actores, Línea de tiempo, Demandas, Acuerdos y compromisos, Documentos e Historial de posiciones) se presentan como bloques plegables, cerrados por defecto. Junto al título de cada sección se muestra un número con la cantidad de objetos que contiene. El usuario puede reordenar las secciones; el orden elegido se guarda y se aplica a todos los casos, así como al orden de impresión del expediente (ver "Imprimir caso"). La sección "Compromisos" cuenta compromisos, no hitos: no existe una sección aparte de hitos, que solo se ven al hacer clic en cada compromiso.~~

~~➕ **Historial de posiciones defendidas:** Sección dedicada, dentro del modal de detalles del caso, al historial de posiciones defendidas tanto por los actores individuales vinculados como por sus respectivas organizaciones o instituciones. Las posiciones y agendas se modelan como un historial evolutivo versionado cronológicamente (no como un campo único que sobrescribe el valor anterior): cada vez que un actor individual o una organización modifica su postura a lo largo del ciclo de vida del conflicto, el sistema registra una nueva entrada fechada con usuario, fecha y hora de registro, conservando íntegramente las posturas previas para consulta y auditoría. Esta evolución se presenta mediante secciones clickeables y desplegables (patrón de acordeón), replicando el mismo comportamiento visual de la relación compromisos → hitos: al hacer clic sobre cada actor u organización, se despliega su secuencia cronológica de posiciones y agendas registradas.~~

~~➕ **Extracción asistida con IA:** Botón "Extraer con IA" disponible en el expediente del caso o del espacio de diálogo, habilitado solo si hay al menos un documento adjunto (sin documentos permanece deshabilitado, con un mensaje indicando el requisito). El flujo consta de: **Paso 1 – Selección**, un modal con lista de documentos adjuntos (selección múltiple) y selección de los tipos de información a proponer (actores, organizaciones, compromisos, hitos y hechos), requiriendo al menos un documento y un tipo para avanzar; **Paso 2 – Bandeja de revisión**, una tabla de propuestas agrupadas por tipo, cada fila editable con un indicador de confianza (alto, medio, bajo), un fragmento del texto de origen y un enlace al documento, con acciones Aceptar y Descartar por fila y acciones masivas "Aceptar todos", "Descartar todos" y "Aplicar seleccionados". Al aplicar, los registros se crean con los mismos flujos y validaciones del alta manual. El flujo puede cancelarse en cualquier paso. En esta entrega, la interfaz constituye un modelo visual de referencia para el flujo de extracción, con un aviso permanente que así lo indica.~~

#### **✅ Ver Alerta desde caso**

Desde la tabla "Alertas vinculadas" del caso, el enlace Ver alerta abre en panel lateral la ficha completa de la alerta temprana asociada en modo consulta, sin abandonar el caso. *(Sin cambios respecto de la versión 1.1.)*

#### **✅ Imprimir caso**

~~Botón ubicado en la cabecera del expediente que abre la vista de impresión del caso en modo consulta, con los datos completos 🔧 en el orden de secciones definido por el usuario (ver "Secciones reordenables" arriba).~~

⚠️ *Nota de resolución:* se mantiene, por ser canon de la versión 1.1, que esta acción entrega al usuario una vista imprimible en formato PDF del expediente; se precisa como detalle técnico que dicha vista se genera mediante la función de impresión del navegador sobre la pantalla de consulta (no hay generación de PDF en servidor), de modo que el propio usuario obtiene el PDF guardándolo desde el diálogo de impresión de su navegador.

#### **✅ Consultar detalle de casos**

~~Al seleccionar el icono Consultar (ojo) en el listado, se despliega una ventana modal de consulta rápida con código, fecha de última actualización, Región, Nivel de riesgo, Estado, Nivel de conflictividad, Resumen del caso, accesos directos a sus secciones (Línea de tiempo, Acuerdos, Demandas, Documentos, Actores, ➕ Historial de posiciones, Caso de análisis Canva) y el botón Abrir expediente completo.~~

#### **✅ Eliminar / Anular / Dar de Baja caso**

~~Al pulsar el icono de anulación (papelera), se despliega una ventana modal que especifica que la anulación es lógica: el registro deja de mostrarse en las bandejas operativas, pero conserva su historial. 🔧 La anulación de un caso es **en cascada**: anula también sus alertas tempranas vigentes vinculadas, su línea de tiempo (hechos), sus demandas y sus compromisos (con sus hitos), junto con sus documentos asociados. ➕ La acción **Restaurar** revierte íntegramente esa misma operación de anulación en cascada. Exige ingresar un Motivo de la anulación con un mínimo obligatorio de 10 caracteres antes de habilitar el botón Anular.~~

#### **🔧 Archivar caso / Reabrir caso**

~~Al pulsar el icono de Archivar caso, se despliega una ventana modal de confirmación. Al pulsar Confirmar, el estado del expediente cambia a Archivado, manteniéndose disponible para consulta. ➕ El caso puede volver a abrirse mediante la acción **Reabrir caso**, dentro de la máquina de estados del expediente: **Abierto → Archivado → Anulado**, con la posibilidad de retornar de Archivado a Abierto cuando corresponda.~~

#### **✅ Exportar**

El desplegable Exportar muestra el contador de filas seleccionadas y ofrece dos alcances de descarga en tres formatos cada uno:

- **Esta selección:** JSON (Datos .json), Excel (Hoja de cálculo .xlsx) y PDF (Tabla imprimible .pdf).  
- **Base completa:** JSON (Todas las entidades .json), Excel (Una hoja por entidad .xlsx) y PDF (Respaldo imprimible .pdf).  
- ~~➕ **Matriz del caso:** genera un archivo Excel con la información de las secciones del caso en formato de matriz, coherente con la plantilla institucional de la Matriz de Conflictos.~~ **Retirado de esta vista:** la descarga de matrices se centraliza en la vista propia de los 17 anexos (`/anexos`).

~~**➕ Trazabilidad con los 17 anexos de la Guía institucional:** El diseño del expediente y sus exportaciones incorpora una matriz de verificación explícita frente a los 17 formatos oficiales de la Guía de Prevención y Gestión de Conflictos Sociales en el Sector Producción, precisando qué anexos quedan cubiertos directamente en el modelo de datos de AACC y cuáles requieren validación o módulos posteriores (ver sección 4, 'Puntos pendientes de validación').~~

Estructura del reporte impreso: incluye título institucional, fecha y hora de generación, total de registros y las columnas: Estado, Prioridad, Nivel de conflictividad, Región, Demandas, Código, Título, Descripción y Descripción riesgo.

#### **🔮 Evolución futura del módulo de Casos (Fases posteriores)**

Se prevén las siguientes capacidades para fases posteriores sobre el módulo de Gestión de Casos y Expediente Integral, fuera del alcance de esta entrega:

- **Historial de conflictividad territorial por lugar (historia\_conflicto\_territorial):** Vinculación del expediente con un registro longitudinal de conflictividad asociado a un territorio o localidad específica más allá del caso individual, preparando la articulación futura con el módulo de Panorama Territorial.  
- **Conexión con el motor backend real de extracción asistida con IA (CT-02 / CU-20, CU-21, CU-22):** Sustitución del modelo visual de referencia de 'Extraer con IA' por el contenedor dedicado de procesamiento documental que propone candidatos a partir de documentos adjuntos y fuentes de lista blanca. Regla obligatoria de aislamiento y seguridad: el servicio de procesamiento con IA no accede directamente a datos personales ni escribe en tablas de negocio; entrega candidatos con nivel de confianza y procedencia trazable sujetos a revisión y validación humana obligatoria.

---

### **2.4. RF-05: Módulo de Compromiso (Seguimiento de Compromisos)**

🔧 Permite registrar, consultar, validar y dar seguimiento al cumplimiento de los compromisos asumidos en espacios de diálogo, mesas y casos vinculados, mediante un modelo de **hitos** y **cuatro estados calculados automáticamente**.

#### **🔧 Listado de compromisos (vista Lista lineal)**

⚠️ *Nota de resolución (confirmada):* el listado deja de mostrar las columnas **Fuente, Fecha y Plazo** que utilizaba la ficha de compromiso de la versión 1.1; esos atributos quedan reemplazados por el modelo de hitos y estados descrito más abajo. La decisión fue confirmada con OAIPCS. La ficha del compromiso conserva esos datos en su bloque «Datos del compromiso».

🔧 **Vista Lista lineal:** muestra el conjunto de compromisos con las columnas **Código, Región, Compromiso (redacción), Tipo de compromiso, Estado, Área responsable y Compartir**. La columna Estado muestra el estado calculado de cuatro estados, la barra de avance de hitos y el contador de hitos vencidos. El orden se resuelve en servidor por cualquiera de las columnas ordenables. Los hitos no se listan en esta tabla; al hacer clic en una fila se abre la **Ficha del compromiso** en el panel lateral (ver más abajo).

🔧➕ **Navegación, franja de resumen y filtros:** la página de Compromisos alterna las vistas **Lista, Calendario e Indicadores**, y ofrece pestañas **Vigentes · Cumplidos · Desestimados · Todos** y un selector entre **Casos** y **Espacios de Diálogo**. La franja de resumen (que respeta los filtros activos) muestra **Vigentes** (con el desglose Pendientes · Vencidos y barra proporcional), **Cerrado** (Cumplidos · Desestimados) y **Establecidos** (Vigentes X · Cerrado Y). Incluye búsqueda por palabra clave (sobre código y redacción) y filtros combinables por **Estado, Región, Área responsable, Tipo de compromiso, Origen** (Espacios de Diálogo / Mesa), **Espacio de Diálogo** específico **y Temática**, además del botón «Limpiar filtros».

#### **🔧 Registrar y Editar compromisos**

El formulario de alta de compromisos se organiza en **tres bloques secuenciales**:

**Bloque 1 – Espacio de diálogo:** permite elegir un espacio existente o crear uno nuevo. Al guardar un espacio nuevo, se le asigna automáticamente un código correlativo `MD-<año>-<NNNN>`. Incluye: Nombre del espacio, Fecha de la sesión, Tipo de espacio (del que se deriva automáticamente el Origen), Caso de conflicto relacionado, Nivel de gobierno, Alcance, Lugar (Región › Provincia › Distrito) y Documento de respaldo (tipo de documento y archivo adjunto obligatorio).

**Bloque 2 – Actores participantes:** repite la estructura de vinculación del expediente del caso: Actor enlazado al directorio, Institución y cargo, Rol en el espacio, Contacto y Tipologías. Incluye los botones "Vincular actor del directorio" y "Nuevo actor".

**Bloque 3 – Compromisos asumidos:** sigue el patrón incremental "+ 1 compromiso a la vez" mediante el botón "Agregar compromiso", partiendo con una fila activa por defecto y permitiendo añadir filas sucesivas una a una. Por cada compromiso se registran: Redacción (qué, quién y cuándo), Área responsable, Tipo de compromiso/acuerdo, Demanda que atiende y la marca de Brecha de género. En consulta/edición se muestra el campo de auditoría "Última actualización"; **no existe el campo "Nueva actualización"**: esa mecánica se reemplazó por la **compartición de enlaces** (botón Compartir). ➕ El selector "Demanda que atiende" muestra por defecto solo las demandas del caso de conflicto elegido en el Bloque 1 (la Temática se hereda automáticamente de la demanda seleccionada).

**Comportamiento al guardar:** se crea o actualiza el espacio de diálogo. Los compromisos se crean en estado Vigente\_Pendiente, con su código correlativo (`<código del espacio>_COMP00#`). El sistema notifica automáticamente al área responsable.

> **Nota:** el campo "Naturaleza" del Bloque 3 se mantiene fuera de la implementación hasta su confirmación formal por parte de OAIPCS (ver sección 4, "Puntos pendientes de validación").

#### **🔧 Exportar**

~~🔧 **Formato de reporte PDF:** muestra el código legible del caso o del espacio (`CS-...` / `MD-...`), con el ancho de columnas ajustado para que el Código se vea completo, sin desbordarse. ➕ La exportación en Excel de la **Matriz Anexo 14** y del **Reporte Mensual para la Alta Dirección** se encuentra disponible dentro del menú Exportar del listado.~~ **Ajuste:** el botón de la Matriz Anexo 14 se retira del menú Exportar de Compromisos; la matriz se descarga desde la vista propia de los 17 anexos (`/anexos`). El Reporte Mensual se conserva.

#### **➕ Modelo del compromiso: ciclo de vida, hitos y estados**

El **compromiso** es la unidad principal de análisis y seguimiento. Cada compromiso tiene un número variable de **hitos**: registros simples, sin plazo propio, normalmente asumidos por la misma área responsable (aunque no siempre). La escritura sobre el estado de cada hito corresponde a **cualquier rol con permiso para editar compromisos** (`core.roles.puede_editar`): el usuario registra el estado luego de consultar a las áreas responsables por los canales institucionales. La RLS de `core.hitos_compromiso` sigue siendo la última barrera de acceso. El estado del compromiso se calcula automáticamente a partir del estado de sus hitos, y también puede actualizarse en sentido inverso (del compromiso hacia sus hitos, ver más abajo).

**Estados del compromiso (cuatro):**

- **Vigente\_Pendiente:** el compromiso está vigente, tiene al menos un hito pendiente y ningún hito vencido. También corresponde a los compromisos recién registrados que aún no tienen hitos (en cuyo caso su avance es 0 %).  
- **Vigente\_Vencido:** el compromiso está vigente y tiene al menos un hito vencido (atrasado). Este estado prevalece sobre Vigente\_Pendiente.  
- **Cumplido:** todos los hitos del compromiso están cumplidos o desestimados, y al menos uno está cumplido.  
- **Desestimado:** todos los hitos del compromiso están desestimados. El compromiso sale de los "vigentes" y se conserva en el histórico.

**Métricas agregadas:** "Establecidos" suma Desestimados, Cumplidos y Vigentes; "Vigentes" suma Pendientes y Vencidos; **"Cerrado" suma Cumplidos y Desestimados**. Estas son métricas de las bandejas e indicadores, no estados propios del compromiso. La franja de resumen del listado se ordena **Vigentes · Cerrado · Establecidos**, y la métrica "Establecidos" muestra el desglose "Vigentes X · Cerrado Y". Las pestañas de filtro del listado son: **Vigentes · Cumplidos · Desestimados · Todos**.

**Regla ordenada de cálculo del estado del compromiso** (se evalúa en este orden, deteniéndose en la primera condición que se cumple):

1. Si todos los hitos están Desestimados, el compromiso es Desestimado.  
2. Si todos los hitos están Cumplidos o Desestimados y al menos uno está Cumplido, el compromiso es Cumplido.  
3. Si al menos un hito está Vencido, el compromiso es Vigente\_Vencido.  
4. Si al menos un hito está Pendiente y ninguno está Vencido, el compromiso es Vigente\_Pendiente.  
5. Si el compromiso no tiene hitos, el estado es Vigente\_Pendiente y su avance es 0 %.

Los estados Cumplido, Desestimado y Pendiente gobiernan el cálculo del porcentaje de avance y el indicador institucional de cumplimiento, mientras que Vencido opera exclusivamente como escalamiento de alerta operativa (basta al menos un hito vencido para derivar el estado Vigente\_Vencido), sin modificar el denominador de hitos válidos en la fórmula de avance.

**Disparadores de recálculo:** el estado del compromiso se recalcula obligatoriamente cuando se crea un hito; se edita el estado de un hito; se anula un hito; se carga masivamente un hito; se confirma la actualización del compromiso hacia sus hitos; o se edita el estado de un compromiso sin hitos.

#### **➕ Gestión de hitos**

Cada hito se codifica como `<código del compromiso>_H00#` y se registra en una sola línea con cinco datos: **Texto, Área encargada, Estado, Fecha de actualización y Usuario que actualizó** (los dos últimos se registran automáticamente). **Los hitos no llevan fecha ni plazo**: no se piden ni se muestran fecha planificada, fecha real, plazo ni evidencia, ni en la vista del caso ni en la del compromiso. El Estado puede ser **Pendiente, Vencido (atrasado), Cumplido o Desestimado**. Al agregar un hito, el Área encargada se llena por defecto con el área responsable del compromiso, y puede editarse en cada hito de forma individual.

Quien tiene permiso para editar compromisos registra manualmente el estado de cada hito, después de consultar a las áreas responsables. Todo hito nuevo se crea por defecto con estado Pendiente, salvo cuando la carga masiva importe explícitamente otro estado válido, o cuando el estado se propague desde el compromiso (ver "Actualización en ambos sentidos" más abajo). El sistema no calcula vencimientos por plazo ni exige evidencia para marcar un hito como Cumplido.

**Fórmula de avance del compromiso:**

```
Avance (%) = (Hitos cumplidos ÷ Hitos no desestimados) × 100
```

Si el compromiso aún no tiene hitos, su avance es 0 %.

**Permisos sobre hitos:**

- **Roles con permiso de edición de compromisos** (`core.roles.puede_editar`: Sectorista, Dirección OAIPCS, Administrador, servicio de agente, analista cualitativo y curador de política): escriben el estado y los campos editables de cada hito; consultan a las áreas responsables por los canales institucionales y registran manualmente el estado. El Administrador acumula todos los códigos de rol, de modo que también edita hitos.
- **Área Técnica (Punto focal) / Consulta (`consulta_lectura`):** consulta e informa; no edita el estado del hito en el sistema; puede adjuntar archivos al compromiso.
- **Alta Dirección:** solo consulta.
- **Última barrera:** la RLS de `core.hitos_compromiso` prevalece sobre cualquier habilitación de la interfaz; si la base niega la escritura, la operación se rechaza. La interfaz replica la regla de edición con `CapacidadesService.puedeEscribirHitos` (equivalente a `puedeEditar`).

#### **➕ Ficha del Compromiso**

La Ficha del Compromiso es el panel lateral (modal) que se abre desde la vista **Lista** (o desde la sección de compromisos de un caso) al hacer clic en un compromiso. Es una vista de lectura con acciones de cabecera y edición inline de hitos.

**Cabecera:** etiquetas con el Estado (cuatro estados), el Área responsable y el Tipo de espacio con su código y enlace «Ver expediente»; debajo van el título (la Redacción del compromiso) y el Código. Las acciones disponibles son **Anular**, **Modificar** y **Compartir** según permisos.

**Metadatos y contexto:** muestra la Región (heredada del espacio de diálogo o caso), el Tipo de compromiso y la fecha de «Última actualización»; otra fila muestra la Demanda que atiende (con enlace). **No existe el campo "Nueva actualización"**; esa mecánica se reemplazó por la **compartición de enlaces** (botón Compartir). La «Última actualización» es la marca automática del último cambio en los detalles del compromiso o en cualquier operación CRUD (alta, edición o anulación; no lectura) de sus hitos.

**Datos del compromiso:** bloque con Caso / Espacio de Diálogo (y su estado), Área responsable e institución, Punto focal, Redacción, **Fuente** y su fecha, **Fecha** de inicio y **Plazo** (derivado del próximo hito o fecha manual, con su estado de vencimiento), Estado de cumplimiento, Estado de hitos / validación, Evidencia, Clasificación y vínculos (Tipo de compromiso, Nivel de gobierno, Alcance registrado y Demanda que atiende) y Criterios SMART. La ficha conserva Fuente, Fecha y Plazo aunque el listado ya no los muestre como columnas. Una sección plegable «Datos del Espacio de Diálogo», cerrada por defecto, contiene el Nivel de gobierno, el Lugar (región) y el acceso «Ver en Actores».

**Adjuntos e historial:** el bloque **Adjuntos del compromiso** permite listar y adjuntar archivos (los archivos se adjuntan según permisos del compromiso). El bloque **Hitos** muestra el progreso y los hitos vencidos y lista cada hito en una fila con **Texto, Área encargada, Estado, Actualizado, Usuario y Adjuntos** (estos últimos desplegables); el bloque de alta/edición de hito sólo se ofrece a quienes pueden escribir hitos, con el selector de estado Pendiente, Vencido, Cumplido y Desestimado. El bloque **Historial** presenta eventos declarados, hitos y adjuntos en orden cronológico. Las fechas se muestran con formato «9 dic 2026».

➕ **Política documental única:** todo documento de respaldo o archivo adjunto a un compromiso se registra como un documento tipado dentro del modelo documental institucional (y no como un campo de archivo aislado), heredando el nivel de clasificación del expediente vinculado y su trazabilidad de auditoría.

#### **➕ Vista de Indicadores**

La vista **Indicadores** de la página de Compromisos presenta los conteos sobre compromisos vigentes (no anulados) y se exporta a CSV:

- Tarjetas resumen: **Compromisos, Vigentes, Cumplidos, No cumplidos, En proceso y Por iniciar**.
- **Ranking por área responsable**, ordenable por columna, con Área, Nombre, Total, Cumplidos, No cumplidos y % de cumplimiento.
- **Situación de plazo**: hito vencido sin cumplir, al día y sin plazo registrado (medido con `hitos_compromiso.fecha_vencimiento`; «sin plazo» indica compromisos sin ningún hito con fecha).
- **Hitos por estado** y **Compromisos por estado**, con el catálogo real de `core.cat_estados_compromiso`.
- Botón **Exportar CSV**.

En esta versión la vista no incluye selector de ventana temporal ni tabla jerárquica por viceministerio; el desglose se presenta por área responsable y la exportación disponible es CSV.

#### **➕ Bandeja de validación, alertas operativas y reportes**

Cuando se registra un compromiso, el sistema notifica al área responsable, que tiene **24 horas** para responder la consulta del sectorista OAIPCS (informar el estado de sus hitos o su desestimación); el sectorista registra en el sistema el resultado de esa consulta. Si pasa el plazo sin respuesta, se activa la alerta **"Por validar · fuera de plazo"** en la bandeja del sectorista (la bandeja es una vista de seguimiento; la escritura del estado del hito corresponde a quien puede editar compromisos, con la RLS como última barrera). El listado y la ficha muestran también las alertas visuales **"Sin hitos"** y **"Vencido"**.

Se envían recordatorios automáticos al área técnica antes del día 20 de cada mes para que informe el avance de sus hitos; el reporte consolidado para la Alta Dirección se emite cada 30 días. El indicador de cumplimiento de la ventana seleccionada se calcula con la fórmula:

```
Cumplimiento (%) = (Cumplidos en la ventana ÷ (Cumplidos en la ventana + Vigentes al cierre de la ventana)) × 100
```

(No incluye los compromisos desestimados. Se calcula por dirección, por viceministerio y en total.) Se habilita la descarga en Excel de la Matriz Anexo 14 y del Reporte Mensual para la Alta Dirección, con resumen de estados y ranking por área según la ventana temporal elegida.

#### **➕ Control de acceso por roles en Compromisos**

- **Roles con permiso de edición de compromisos** (`core.roles.puede_editar`: Sectorista, Dirección OAIPCS, Administrador, servicio de agente, analista cualitativo y curador de política): registran espacios de diálogo y compromisos, validan los compromisos establecidos y escriben el estado y los campos editables de los hitos. La interfaz replica esta regla con `CapacidadesService.puedeEscribirHitos`, que equivale a `puedeEditar`.  
- **Área Técnica (Punto focal de dirección u organismo) / Consulta (`consulta_lectura`):** informa al sectorista OAIPCS el avance de sus hitos y su conformidad o desestimación; no registra estados de hito en el sistema; puede adjuntar archivos al compromiso.  
- **Alta Dirección:** consulta indicadores, tableros y reportes mensuales.  
- **Administrador:** administra los catálogos maestros del módulo y, al acumular todos los códigos de rol, también puede editar compromisos e hitos.  
- **Última barrera:** la RLS de `core.hitos_compromiso` (y del resto de tablas del módulo) prevalece sobre cualquier habilitación de la interfaz; si la base niega la escritura, la operación se rechaza.

#### **➕ Modelo de datos**

El esquema relacional incluye: una relación obligatoria entre el compromiso y el espacio de diálogo o mesa (código `MD-<año>-<NNNN>`); un enlace directo con la Demanda que atiende (de la que el compromiso hereda su Temática); los atributos Tipo de compromiso y Origen (Espacio de diálogo o Mesa, derivado del Tipo de espacio); y un campo de auditoría "Fecha de última actualización", calculado a partir del cambio más reciente en el compromiso, en cualquiera de sus hitos o en sus archivos adjuntos.

#### ~~**➕ Catálogos administrables, codificación y trazabilidad**~~

~~El rol Administrador puede editar las etiquetas (sin alterar los códigos internos) de los siguientes catálogos: Tipo de compromiso, Temática, Tipo de espacio, Nivel de gobierno, Rol en el espacio, Tipologías, Tipo de documento, Prioridad de alerta y Estados del compromiso.~~

~~Se incluyen textos de ayuda en botones informativos para cada Temática, para "Espacio de diálogo" (espacio sin norma) y para "Mesa" (espacio constituido por norma), así como para las definiciones de Establecidos, Vigentes, Pendiente, Vencido, Cumplido y Desestimado. La generación automática de códigos sigue el estándar: espacio `MD-<año>-<NNNN>`, compromiso `<código del espacio>_COMP00#` e hito `<código del compromiso>_H00#`. Todo cambio de estado, hito o adjunto queda registrado en el historial, con usuario, fecha, hora y sustento. Los estados de la exportación Matriz Anexo 14 se alinean con los cuatro estados del compromiso, y el diccionario de datos documenta qué columnas son obligatorias.~~

#### ~~**➕ Carga masiva de compromisos e hitos**~~

~~**Carga de compromisos:** habilita la carga desde Excel hacia un caso o espacio de diálogo elegido, con las columnas del Bloque 3 (Redacción, Área responsable, Tipo de compromiso, Demanda que atiende y Brecha de género), usando el mismo flujo de plantilla, vista previa y validación descrito en 2.1. La demanda se valida contra las demandas del caso. Los compromisos se crean en estado Vigente\_Pendiente, con su código correlativo, y se notifica al área responsable.~~

~~**Carga de hitos con sus compromisos:** una plantilla única en la que cada fila es un hito e incluye los datos de su compromiso. Si el compromiso no existe, se crea con las reglas anteriores; si ya existe, el hito se asocia a él por su código. Cada hito se carga con su Texto, Área encargada y Estado; la plantilla solo admite los estados Pendiente, Vencido, Cumplido o Desestimado (una fila con otro valor se rechaza en la vista previa). No incluye columnas de plazo, evidencia ni motivo. Si la fila no indica área, se usa el área responsable del compromiso. El sistema registra la fecha de actualización y el usuario. Después de la carga, se recalcula el estado de cada compromiso según las reglas descritas arriba.~~

#### ~~**➕ Actualización de estados entre hitos y compromisos en ambos sentidos**~~

~~El sectorista OAIPCS actualiza manualmente el estado de los hitos según lo que informen las áreas responsables, y el estado del compromiso se recalcula en consecuencia. También puede actualizarse en sentido inverso: si el usuario cambia manualmente el estado de un compromiso que tiene hitos, el sistema pregunta "¿Aplicar estado a todos los hitos registrados?". Si confirma:~~

- ~~Si el compromiso pasa a un estado vigente abierto (Vigente\_Vencido o Vigente\_Pendiente), el cambio se aplica únicamente a los hitos abiertos (Pendiente / Vencido), preservando intactos los hitos que ya se encontraban en estado Cumplido o Desestimado.  ~~
- ~~Si el compromiso pasa a Cumplido o Desestimado, la actualización aplica a todos los hitos abiertos o no desestimados, según corresponda.  ~~
- ~~Si no confirma, el cambio no se aplica y el compromiso conserva el estado calculado por sus hitos.  ~~
- ~~En un compromiso sin hitos, el estado se establece directamente.~~

~~Los hitos no se listan como sección aparte: se ven únicamente al hacer clic en cada compromiso, con los cinco datos descritos arriba y ningún otro. La sección de compromisos del caso, el listado de compromisos y el modal de detalle muestran la misma información y el mismo detalle de hitos; un cambio en una vista se refleja en las demás. Cada cambio, individual o masivo, actualiza la fecha de actualización y el usuario del hito, y queda registrado en el historial.~~

#### **🔮 Evolución futura del módulo de Compromisos (Fases posteriores)**

Se prevén las siguientes capacidades para fases posteriores sobre el módulo de Seguimiento de Compromisos, fuera del alcance de esta entrega:

- **Notificaciones automáticas multicanal por disparadores:** Procesos programados (pg\_cron / pg\_notify) para emitir alertas preventivas ante compromisos próximos a vencer (7 días y 3 días) o vencidos sin evidencia, así como recordatorios por hitos con más de 30 días sin actualización, con entrega multicanal (correo electrónico, WhatsApp Business y notificaciones en tablero) y resúmenes periódicos (digest diario/semanal).  
- **Subtipos especializados y vistas externas:** Incorporación en fases posteriores de subtipos especializados de compromiso (como compromisos de inversión pública / PIP) y vistas de seguimiento diferenciadas para actores externos, manteniendo el modelo interno simplificado de 4 estados (sin integración con SESIGUE / SGSD, descartada por innecesaria para la gestión sectorial de PRODUCE).

---

### **2.5. ➕ Requerimientos Transversales de Arquitectura y Operación**

*(Sección íntegramente nueva: agrupa reglas de negocio y de arquitectura que aplican de forma transversal a varios de los módulos descritos en 2.1 a 2.4.)*

#### **➕ Herencia territorial en cascada**

La región, la ubicación completa (Región › Provincia › Distrito, mediante el catálogo territorial oficial INEI) y el nivel de clasificación de información de un caso se heredan por defecto hacia actores, organizaciones, compromisos, hitos y alertas tempranas vinculadas. Para cada entidad que hereda región, el sistema guarda un indicador que distingue si la región es heredada o fue editada manualmente: cuando cambia la región del caso o de la organización de origen, se actualizan solo las entidades con región heredada (las editadas manualmente se conservan). Si el usuario escribe la región a mano en una alerta temprana sin caso ni espacio de diálogo, esa región se considera editada manualmente. Toda actualización o conservación de región queda registrada en el historial, con usuario, fecha y hora, valor anterior y valor nuevo.

Antes de aplicar un cambio de región que pueda sobrescribir un valor existente, se muestra un mensaje de confirmación (distinto de una alerta temprana), tanto cuando una alerta cambia de caso vinculado como cuando la carga masiva de la Matriz de Conflictos modifica la región de casos con entidades vinculadas (en este último caso, mostrando previamente un resumen de las entidades afectadas). Cuando se vincula o edita una entidad con una región distinta a la del caso, aparece un aviso informativo breve que desaparece por sí solo a los 4 segundos, sin bloquear el guardado ni requerir acción del usuario.

Los niveles de clasificación de información (0 a 5\) de un caso se heredan de la misma manera hacia sus alertas tempranas, espacios de diálogo, compromisos, hitos y archivos adjuntos, de modo que las reglas de visibilidad y de permisos de edición apliquen criterios coherentes en todo el expediente. Si la clasificación del caso sube, el sistema sube siempre la de todas las entidades vinculadas (incluso si fue modificada manualmente), salvo una excepción autorizada por la matriz de permisos vigente; las reducciones de clasificación se rigen por esa misma matriz. Dado que el volumen de actores, alertas y compromisos de un caso suele no ser elevado, esta propagación se ejecuta de forma síncrona, sin degradar la experiencia del usuario.

#### ~~**➕ Filtro de Región en listados**~~

~~El filtro "Región" (con la opción "Nacional") está disponible, combinable con los demás filtros, en los listados de Actores, de Organizaciones e Instituciones y de Alertas Tempranas; en Alertas, complementa el filtro por Distrito. La ventana emergente de búsqueda de entidades reutiliza estos mismos filtros.~~

~~En la etapa inicial, mientras no existan registros con región, provincia o distrito asignados, las listas y filtros por ubicación aparecerán vacíos; en ese caso la interfaz muestra un mensaje indicando que no hay registros, sin tratarlo como un error, y la creación de nuevas entidades sigue disponible con normalidad.~~

#### **➕ Marca "Priorizado" unificada**

La marca "Priorizado" (valores Sí/No) está disponible en alertas tempranas, casos, espacios de diálogo, compromisos, actores y organizaciones e instituciones de todos los directorios, y se muestra como indicador (badge) en todas las vistas correspondientes (listados de actores y directorios, compromisos, alertas y casos), permitiendo filtrar y ordenar en cada una.

Si el nivel de riesgo de una alerta temprana, de un caso o de un espacio de diálogo es Alto, el sistema lo marca automáticamente como Priorizado (en las alertas, además, fija la prioridad en su valor más alto). En compromisos, actores y organizaciones e instituciones, la marca se activa automáticamente si la entidad está vinculada a un caso, espacio o alerta priorizada, o puede asignarse manualmente por usuarios autorizados. El sistema registra si la marca fue automática o manual, y solo actualiza las automáticas ante cambios posteriores.

#### **➕ Sugerencias de coincidencia**

Al añadir un actor, una organización o institución, un compromiso u otra entidad, un desplegable muestra mientras se escribe recomendaciones textuales de coincidencia con registros existentes, para evitar duplicados y reutilizar registros ya creados. Las sugerencias se buscan solo en el ámbito territorial del caso (su región o, si es nacional, el ámbito nacional); no se consultan registros de otras regiones. Al añadir actores a un espacio de diálogo o mesa existente, los participantes de sesiones anteriores del mismo espacio aparecen primero en las sugerencias, incluso antes de escribir.

#### ~~**➕ Ayudas contextuales desactivables**~~

~~El sistema ofrece dos modalidades de ayuda para orientar el llenado de formularios, cada una desactivable por separado en la configuración del usuario: **ventanas emergentes** (si el usuario mantiene el cursor 1 segundo sobre una columna de las plantillas y vistas previas de carga masiva, indicando si la columna es obligatoria u opcional y qué debe contener, aplicable a todas las plantillas de carga masiva) y **mensajes incrustados** (instrucciones breves dentro de los demás formularios).~~

#### **➕ Importación y exportación automática de la Matriz de Conflictos**

Se habilita la carga masiva de la Matriz de Conflictos directamente desde la interfaz web, mediante un endpoint dedicado que permite ejecutarla sin pasos manuales adicionales. Se estandarizan las 25 columnas de la plantilla Excel institucional, y se incluye la columna de código de caso en la exportación de la matriz, de modo que el archivo exportado pueda volver a importarse directamente.

#### **➕ Vista propia de los 17 anexos**

La matriz de verificación de los 17 anexos de la Guía institucional se presenta en una **vista propia** (`/anexos`), dividida por secciones (Casos y demandas, Alertas tempranas, Compromisos, Conflictividad y territorio, Espacios de diálogo y reuniones, Reportes). Cada instrumento disponible se puede **descargar en Excel**; los anexos sin generador se muestran con su estado (`Parcial` o `Pendiente`) y sin botón de descarga. Se **retiran los botones de las matrices** de las vistas existentes (Matriz del equipo y Matriz Anexo 14 en Compromisos; Matriz del caso en Casos), que pasan a centralizarse en esta vista.

#### **➕ Módulos fuera de alcance y estándar documental**

Quedan formalmente fuera del alcance de esta entrega v1.2 las siguientes opciones del menú lateral, detalladas en la sección 2.6:

- Panorama territorial.
- Clima social.
- Reuniones.
- Resultados.
- Documentos (módulo independiente).
- Locales / Mapa.

Se mantiene la ortografía institucional correcta (incluido el término "WhatsApp") en toda la documentación y la interfaz, se asegura que todos los párrafos descriptivos estén completos y que las fechas consignadas en el material de referencia sean consistentes entre sí.

El Documento de Análisis incorpora, como artefactos técnicos de respaldo, los Diagramas de Casos de Uso (UML), el Diccionario de Datos, la Matriz de Permisos por Rol y la matriz de trazabilidad con los Memorandos N.° 00000169 y N.° 00000171-2026-PRODUCE/OAIPCS.

#### **➕ Política documental única transversal**

Todo documento, respaldo o evidencia adjunta en cualquiera de los módulos priorizados de AACC (Actores, Alertas Tempranas, Casos/Espacios de diálogo y Compromisos) se registra como un documento tipado dentro del modelo documental institucional (y no como un campo de archivo aislado), heredando el nivel de clasificación de información (0 a 5\) del expediente o entidad vinculada y manteniendo su trazabilidad completa de auditoría, aun cuando el módulo independiente de 'Documentos' permanezca fuera del alcance de esta entrega.

### **2.6. 🔮 Módulos Complementarios, Requerimientos de Negocio para la RED-RADAR PRODUCE y Hoja de Ruta (Fases posteriores)**

*(Sección nueva que delimita los módulos diferidos fuera del alcance de esta entrega v1.2 y establece los requerimientos funcionales y de negocio para que el sistema soporte operativamente a la RED-RADAR PRODUCE en fases posteriores.)*

#### **🔮 Naturaleza y alcance institucional de la RED-RADAR PRODUCE**

De acuerdo con los Lineamientos para la Prevención y Gestión de Conflictos Sociales en el Sector Producción (numeral 5.4.2.2), la Guía sectorial (numeral 8.1.2.2) y la Guía Operativa para la Implementación de la RED-RADAR PRODUCE, esta red constituye el mecanismo sectorial de articulación territorial multinivel y descentralizada coordinado metodológica y técnicamente por la OAIPCS a nivel nacional. Su finalidad es el monitoreo permanente del clima social y la identificación temprana de señales de tensión, discrepancias y controversias en el Sector Producción antes de que escalen a conflictos sociales abiertos o crisis, operando mediante cuatro frentes de acción (prevención oportuna, articulación sectorial, fortalecimiento de capacidades y alianzas estratégicas) y articulando cuatro niveles de actores:

- **OAIPCS:** Coordinación metodológica y técnica nacional, consolidación, análisis y uso estratégico de la información.  
- **Unidades orgánicas, programas y organismos públicos adscritos del sector:** IMARPE, ITP, SANIPES, FONDEPES, PNDP, Programa Nacional Tu Empresa, así como las Direcciones/Gerencias Regionales de la Producción (DIREPRO/GEREPRO) y Gobiernos Locales, que aportan insumos técnicos, científicos y regulatorios.  
- **Entidades públicas con presencia territorial:** Otras instituciones del Estado con competencia en la conflictividad sectorial (PCM/SGSD, Defensoría del Pueblo, DICAPI, MININTER/PNP, SBN, entre otras), actuando en complementariedad con espacios regionales existentes como los COPREGESCON, sin sustituir funciones ni duplicar intervenciones.  
- **Actores sociales sectoriales:** Representantes de organizaciones sociales territoriales de pescadores artesanales, acuicultores, MYPE e industria, cuando la naturaleza de la situación lo requiera.

#### **🔮 Requerimientos de negocio adicionales para la utilidad operativa de AVISA en la RED-RADAR PRODUCE**

Para que AVISA funcione como soporte efectivo de la RED-RADAR PRODUCE y no únicamente como un repositorio reactivo de conflictos abiertos, se incorporan los siguientes requerimientos de negocio para fases posteriores (con puntos de anclaje ya previstos en el modelo de datos de AACC):

- **Directorio de Puntos Focales Territoriales (Titular y Alterno) y Matriz de Capacidades (Anexo 2):** Ampliar la gestión de responsables y contactos institucionales para registrar explícitamente puntos focales titulares y alternos por entidad y territorio (DIREPRO/GEREPRO, IMARPE, SANIPES, ITP, GORE y gobiernos locales), incorporando el registro de su diagnóstico de capacidades operativas en las seis dimensiones de la Guía Operativa (comunicación y articulación territorial; recopilación, síntesis y reporte; manejo de herramientas digitales; escucha activa y relacionamiento; identificación y validación de información; y sistematización) y sus brechas de fortalecimiento para orientar acciones de capacitación y microaprendizaje.  
- **Gestión del ciclo de instalación territorial de la Red:** Habilitar en el módulo de espacios de articulación el flujo específico de instalación de redes territoriales, vinculando como documentos tipados sus instrumentos oficiales (Ficha de diagnóstico territorial participativo, Guion de preguntas orientadoras, Acta de Instalación y acuerdos operativos iniciales sobre responsabilidades y canales de intercambio), evitando registros dispersos.  
- **Bandeja de señales tempranas y tamizaje de rumores (Pre-Alerta):** Crear un canal ligero de captura de indicios, percepciones y señales débiles reportadas desde el territorio por los puntos focales (con baja fricción de registro), permitiendo al sectorista OAIPCS contrastar fuentes y distinguir rumores de hechos verificados antes de promover el registro a una Alerta Temprana formal (RF-02), conservando la trazabilidad de origen.  
- **Generación estandarizada de los cinco productos oficiales de la RED-RADAR:** Estructurar reportes y salidas consolidadas a partir de los módulos AACC para producir: (1) Reportes de Alerta Temprana (alineados supletoriamente con el Protocolo de Alertas Preventivas de la SGSD, R.S.G.S.D. N.° 022-2023-PCM/SGSD); (2) Mapeo integrado de casos; (3) Consolidados de clima social (general y focalizado); (4) Planes de trabajo territoriales; y (5) Reporte Regional de Conflictividad y Demandas (Anexo N.° 2 de la Guía sectorial).  
- **Coordinación concurrente sin duplicidad (COPREGESCON y órganos adscritos):** Permitir etiquetar en expedientes y alertas la articulación concurrente con mecanismos regionales como los COPREGESCON y habilitar flujos de consulta técnica rápida hacia puntos focales de órganos adscritos (por ejemplo, alertas oceanográficas o de biomasa de IMARPE o alertas sanitarias de SANIPES) vinculados a las ventanas de atención de 24 a 72 horas.  
- **Protección de informantes territoriales y privacidad comunitaria:** Aplicar de forma estricta la escala graduada de identificación de actores (niveles 3, 4 y 5 de RF-01), el enmascaramiento por rol y la agregación territorial mínima en localidades o caletas con pocos actores registrados, garantizando la confidencialidad de los reportes preventivos conforme a la Ley N.° 29733 y la Quinta Disposición Complementaria Final de los Lineamientos.  
- **Planes de Acción Rápida (PAR) y generación de intervenciones:** Vincular los espacios de diálogo, reuniones preparatorias y alertas priorizadas con la formulación y seguimiento de Planes de Acción Rápida (PAR) e intervenciones preventivas territoriales, articulando las acciones recomendadas con responsables y plazos.  
- **Ingesta multimedios, trazabilidad normativa y boletines estructurados:** Incorporar en el flujo documental y de extracción asistida la transcripción y procesamiento de audios (MP3) vinculados a la línea de tiempo de normas y meses, la vinculación de normas y resoluciones (RS) con actores comunicados y acciones de fiscalización, y plantillas automatizadas de salida (Análisis de caso, Comparación de casos por columnas para evaluar eficacia de intervenciones, Boletín de resultados y compendio de cambios normativos).

#### **🔮 Delimitación de los demás módulos diferidos fuera del alcance v1.2**

Permanecen fuera del alcance funcional de la entrega v1.2 y se proyectan para etapas siguientes de desarrollo:

- **Panorama territorial:** vista geográfica de entrada con distribución de casos por ámbito y región; no forma parte del alcance operativo de v1.2, que se concentra en Actores, Alertas Tempranas, Casos y Compromisos.  
- **Clima Social:** Tablero e informes periódicos de Clima Social General y Focalizado para medir la evolución territorial y subsectorial de tensiones latentes.  
- **Reuniones:** Gestión integral de agenda, convocatorias y actas de sesiones institucionales ordinarias y preparatorias, complementaria a los espacios de diálogo y mesas (MD-\<año\>-\<NNNN\>) cubiertos en RF-03 y RF-05.  
- **Resultados:** Módulo de evaluación de impacto, eficacia de la intervención preventiva y sostenibilidad de acuerdos post-conflicto.  
- **Locales / Mapa (PAN-11):** Visor cartográfico e inventario georreferenciado de locales institucionales, desembarcaderos pesqueros artesanales (DPA), caletas, parques industriales y capas territoriales de conflictividad.  
- **Documentos (módulo independiente):** Interfaz autónoma de repositorio documental centralizado, cuya estructura subyacente ya opera transversalmente en v1.2 mediante la política documental única (ver sección 2.5).  
- **Argumentario Institucional:** Biblioteca estructurada de mensajes clave, líneas discursivas validadas y fichas de vocería por conflicto o temática crítica para la Alta Dirección y la comunicación estratégica preventiva.  
- **Motor backend real de procesamiento e IA (CT-02):** Despliegue del contenedor dedicado de ingesta de fuentes de lista blanca y extracción documental asistida bajo aislamiento de datos personales y validación humana obligatoria (ver secciones 2.2 y 2.3).  
- **Planes de Acción Rápida (PAR) e Intervenciones:** Módulo operativo para formular, asignar y monitorear Planes de Acción Rápida (PAR) derivados de alertas tempranas o espacios de diálogo.  
- **Vistas transversales por Mesas, Funciones y PRODUCE:** Vistas analíticas consolidadas que cruzan la estructura orgánica de PRODUCE, la transferencia de funciones a Gobiernos Regionales (GORE) y el estado de las mesas de diálogo.

### **2.7. 🔮 Arquitectura de Indicadores por Nivel de Madurez y Cierre de Brechas de Datos (Fases posteriores)**

*(Sección nueva que estructura el sistema de medición e inteligencia analítica de AVISA por niveles progresivos de madurez y define la estrategia de cierre de brechas de datos mediante interoperabilidad administrativa sectorial.)*

#### **🔮 Principios de diseño métrico y parsimonia analítica**

Para evitar la saturación operativa de los puntos focales y de los sectoristas de OAIPCS, el sistema de indicadores de AVISA adopta un enfoque dinámico y evolutivo regido por tres criterios: (i) **selección enfocada en valor decisorio**, priorizando métricas accionables sobre inventarios exhaustivos de variables; (ii) **periodicidad calibrada para señales débiles**, combinando monitoreo continuo de alertas críticas con cortes mensuales y trimestrales para detectar puntos de inflexión territorial; y (iii) **rigor estadístico acorde al tamaño muestral**, restringiendo el uso de algoritmos complejos de aprendizaje automático (*Machine Learning*) sobre muestras históricas reducidas (como la serie base de casos AVISA) en favor de reglas deterministas y puntajes aditivos auditables (*score aditivo*), evitando el sobreajuste (*overfitting*) y las inferencias espurias.

#### **🔮 Niveles progresivos de madurez de indicadores**

El ecosistema de indicadores se organiza en tres niveles evolutivos:

| Nivel de madurez | Alcance analítico y temporal | Indicadores clave y métricas operativas | Estado y horizonte |
| :---- | :---- | :---- | :---- |
| **Nivel 1 · Analítica Descriptiva Operativa** | Monitoreo en tiempo real y cortes periódicos (mes, trimestre, año) de la carga de trabajo, tiempos de atención y cumplimiento de compromisos en AACC. | • Conteo y distribución de Alertas Tempranas (Total, Atendidas, Pendientes, Sin caso y Por validar fuera de plazo \> 24 h).
• Tasa de cumplimiento de compromisos por dirección y viceministerio: Cumplidos ÷ (Cumplidos \+ Vigentes al cierre), excluyendo desestimados.
• Avance porcentual por compromiso: Hitos cumplidos ÷ Hitos no desestimados.
• Alertas preventivas de vencimiento de vigencia de organizaciones y juntas directivas (OSPA, gremios MYPE/industriales). | **Cubierto en v1.2** (bandejas AACC y Vista de Indicadores de Compromisos). |
| **Nivel 2 · Analítica Diagnóstica y de Latencia Administrativa** | Identificación de cuellos de botella burocráticos ("trampas de conflicto") y medición de brechas de atención institucional antes del escalamiento social. | • **Ventana de oportunidad preventiva (B4):** Días transcurridos entre la emisión de la Alerta Temprana y la ocurrencia de hechos críticos registrados en la línea de tiempo del caso.
• Mediana de días de resolución de trámites críticos vinculados a demandas sectoriales (SITRADOC / TUPA).
• Índice de latencia interinstitucional entre PRODUCE, órganos adscritos y gobiernos regionales (incluyendo flujos de transferencia de funciones GORE).
• Tasa de formalización, carné de pesca, capacitación y habilitación sanitaria en zonas priorizadas (SANIPES / FONDEPES) y brechas de informalidad en acuicultura.
• Evolución longitudinal de conflictividad por territorio y cambio de posturas de actores. | **Fases posteriores** (vinculado a módulos Resultados, Clima Social e interoperabilidad interna). |
| **Nivel 3 · Alerta Temprana Multi-fuente y Modelos Deterministas / Híbridos** | Cruce de variables socio-productivas, oceanográficas, satelitales y territoriales mediante reglas y puntajes aditivos auditables para anticipar focos de tensión. | • **Índice de Brecha de Infraestructura vs. Exposición (B1):** Contraste territorial entre exposición a riesgos productivos/climáticos y disponibilidad de infraestructura de apoyo (desembarcaderos DPA, equipamiento).
• **Índice de Brecha Capacidad OSPA vs. Exigencia Normativa (B2):** Relación entre el nivel de formalización, carné de pesca y capacidades organizativas de las OSPA frente a las exigencias regulatorias vigentes.
• **Índice de Incidencia OSPA vs. Capacidad del Estado Local (B3):** Contraste entre la densidad/incidencia de organizaciones sociales de pescadores artesanales y la capacidad operativa presencial de DICAPI, DIREPRO/GEREPRO y FONDEPES en el territorio.
• **Dimensión Socio-Oceanográfica y Trazabilidad Pesquera:** Cruce de anomalías térmicas y de biomasa (IMARPE / ENFEN) con permisos de pesca, registros de desembarques, datos de naves (SISESAT–AIS/DICAPI) y recursos por caleta (D.S. N.° 014-2024-PRODUCE).
• **Dimensión Territorial, MYPE y Mercados (MYPE/Parques):** Detección temprana de expansión perimetral o conflictos de uso en polígonos industriales (PNDP / SNPI), compras públicas MYPE / Red-CITE y monitoreo de oferta/demanda de mercados sectoriales. | **Fases posteriores** (sujeto a convenios de interoperabilidad y validación metodológica). |

#### **🔮 Estrategia de cierre de brechas de datos mediante registros administrativos**

Las encuestas estadísticas tradicionales presentan rezagos temporales y agregación departamental insuficiente para la prevención temprana de conflictos. Para cerrar esta brecha sin imponer carga adicional de digitación en campo, AVISA proyecta reutilizar registros administrativos sectoriales e intersectoriales ya existentes, logrando **granularidad temporal mensual (o continua en alertas)** y **granularidad espacial distrital y por unidad operativa crítica** (caleta, desembarcadero pesquero artesanal \- DPA, cuenca hidrográfica o parque industrial), articulados mediante el catálogo oficial de ubigeo INEI:

- **Subsector Pesca y Acuicultura:** Registros de seguimiento satelital (SISESAT), reportes de descarga y bitácoras electrónicas (DGSFS-PA), boletines oceanográficos y de biomasa (IMARPE), habilitaciones sanitarias (SANIPES), créditos y desembarcaderos (FONDEPES), permisos de pesca, datos de naves, registros de carné de pesca, registros de formalización acuícola y padrones de organizaciones sociales de pescadores artesanales (OSPA).  
- **Subsector MYPE e Industria:** Registro Único de Contribuyentes y estado tributario (SUNAT), permisos de comercio exterior y trazabilidad CITES (VUCE), inventario del Sistema Nacional de Parques Industriales (PNDP), intervenciones de la Red-CITE (ITP) y registros de procesos de compras públicas MYPE.  
- **Articulación Hídrica, Ambiental y Territorial:** Monitoreo de calidad y disponibilidad hídrica (ANA SIAGUA / ECA Agua D.S. N.° 004-2017-MINAM), control marítimo (DICAPI) y seguimiento territorial de espacios de diálogo (PCM/SGSD).

#### **🔮 Trazabilidad frente a los requisitos institucionales de OGTI**

La evolución funcional del sistema mantiene trazabilidad explícita contra los **31 requisitos técnicos y funcionales** levantados en el diagnóstico conjunto con OGTI (12 funcionales `RF-01` a `RF-12`, 9 de seguridad `RS-01` a `RS-09` y 10 no funcionales `RNF-01` a `RNF-10`). Mientras el modelo conceptual de datos cubre directamente los pilares de roles base, vigencia de actores y escalabilidad, los requerimientos transversales de infraestructura institucional (integración con SSO institucional, publicación en el portal de aplicaciones de SITRADOC, auditoría completa de accesos de lectura, política de respaldo y recuperación RPO/RTO, alta disponibilidad mayor o igual al 99 %, interoperabilidad vía API REST estandarizada y despliegue en servidores institucionales sin cuentas personales) se ejecutan progresivamente en coordinación directa con OGTI conforme al plan de fases.

### **2.8. 🔮 Visión Arquitectónica de Largo Plazo, Gobernanza KAG/Multi-Agente e Institucionalización (Fases posteriores)**

*(Sección nueva que establece la arquitectura objetivo de largo plazo para consolidar AVISA como plataforma de inteligencia preventiva auditable y conforme a la normativa nacional de gobernanza digital e inteligencia artificial.)*

#### **🔮 Grafo de Conocimiento Bitemporal (KAG) y trazabilidad de evidencia**

En su evolución de largo plazo, el núcleo relacional de AACC se complementa con una capa de Grafo de Conocimiento Bitemporal (*Knowledge Augmented Generation \- KAG*) diseñada para reconstruir con precisión histórica tanto la validez real de los hechos en el territorio (*tiempo válido*) como el momento exacto de su registro o actualización en el sistema (*tiempo de transacción*):

- **Procedencia granular de cada dato:** Toda relación entre actores, organizaciones, territorios, cuencas, especies o compromisos, así como cada atributo crítico, se respalda mediante entidades explícitas de evidencia documental (vinculando cada afirmación con su documento fuente, fragmento de origen, nivel de confianza y marca de validación humana), garantizando auditabilidad total ante OGTI y la Contraloría General de la República.  
- **Ejecución segura sobre motor estándar:** Las consultas y recorridos del grafo operan directamente sobre SQL en base de datos institucional respetando las políticas de seguridad por fila (*Row-Level Security \- RLS*) del usuario autenticado, reservando herramientas externas de análisis de redes exclusivamente para procesamiento analítico por lotes (*batch*) bajo control de permisos.  
- **Análisis estructural de redes, análisis cualitativo asistido (QDA/Lexicometría) y síntesis multicapa:** Articulación del grafo bitemporal con análisis de redes de actores y mapa de poder (metodología MACTOR y medición de tensión por movilización), herramientas de análisis cualitativo y lexicométrico (QDA/Lex) sobre estudios técnicos (IMARPE, GORE) y síntesis investigativa (*Deep Research \+ KAG*) estructurada en tres dimensiones analíticas: (i) *Identitaria y de coyuntura*, (ii) *Causal* (articulación con otras entidades y disputa por recursos) y (iii) *Cultural*, complementada por un repositorio institucional de literatura académica, cambios normativos y acervo especializado.

## **🔮 Generación y modificación de propuestas de intervención sobre el KAG (Caso demostrativo en Piura: PIP Laboratorio SANIPES – Sechura, CUI N.° 2287962\)**

La infraestructura multiagéntica sobre el grafo de conocimiento temporal (KAG) no se limita a diagnosticar conflictos ni a acumular memoria epistémica: opera también como motor de diseño, formulación y recalibración de **propuestas de intervención** (nuevas estrategias operativas o modificaciones a planes ya existentes) ancladas en evidencia trazable, perfiles longitudinales de actores y escenarios validados.

### **A) Mecanismo de síntesis y modificación de propuestas en el KAG**

Cuando existe una propuesta previa —o una hoja de ruta institucional— y surgen nuevos hallazgos territoriales, lecturas de actores o alertas de escalamiento, el sistema ejecuta un ciclo estructurado de modificación asistida sobre el grafo. El ciclo completo tiene diez pasos, no tres, y cada paso tiene reglas propias que ningún agente puede violar.

**Paso 1\. Detección de desajustes entre propuesta y realidad territorial.** El agente orquestador cruza los supuestos de la intervención vigente (recuperación física de un predio, cronogramas de obra, talleres informativos estandarizados) con las evidencias recientes ingresadas al KAG. Las evidencias recientes pueden ser de siete tipos: académica primaria y secundaria, cualitativa de campo, documental y archivística, estadística, conocimiento local/tradicional y trazas digitales. El agente de perfilamiento (Capa 0\) aporta los perfiles longitudinales de los actores: qué declararon, qué cumplieron, cómo cambió su patrón. El detector de anomalías alerta si una organización tradicionalmente negociadora muestra un giro hacia la radicalización respecto de su propia distribución histórica. El agente de recuperación (Capa 1\) busca multisemántica y multilingüemente (castellano, quechua, aimara) si hay evidencia nueva en actas, entrevistas, mapas de actores, percepción vecinal, redes y prensa local. El sistema registra explícitamente qué evidencia es nueva y qué evidencia ya se usó para construir la propuesta original: eso alimenta el mapa de uso novedoso.

**Paso 2\. Identificación de puntos de fricción y supuestos no validados.** El agente de clasificación (Capa 4\) y el agente de formación de constructos (Capa 3\) señalan dónde una medida prevista choca con marcos locales de significación (percepciones de contaminación, desposesión, obligación con los ancestros, con el mar, con la comunidad), con asimetrías de poder o con rutas de escalamiento observadas en antecedentes comparables. La capa hermenéutica registra cada fricción con metadata: quién habla, desde qué posición, en qué asamblea, con qué ambigüedad. Las resistencias hermenéuticas se registran como nivel 4: la app puede medir el cumplimiento, no puede medir la obligación. El sistema registra tres límites explícitos: zona ciega (incertidumbre radical: un El Niño fuerte, una veda sin precedente, un cambio normativo sin datos históricos), problema de poder (justicia epistémica: la interoperabilidad sin justicia epistémica es colonialismo metodológico) y problema del sentido (la reciprocidad en la caleta es obligación con los ancestros, no solo trato justo). Cada fricción se vincula a los nodos, extractos y testimonios que la respaldan.

**Paso 3\. Formulación de opciones y modificaciones trazables.** El agente de simulación modela escenarios sobre casos históricos independientes: (a) fiscalización pura sin reciprocidad (proyecta pesca escondida en caletas de alta reciprocidad y bloqueo del muelle), (b) talleres simbólicos sin control efectivo (proyecta incumplimiento generalizado), (c) fiscalización diferenciada co-diseñada con compromisos verificables del Estado y el municipio (proyecta cumplimiento sostenido). El agente de generación documental produce opciones alternativas o ajustes incrementales —especificando factores habilitantes, detonantes a evitar, acciones priorizadas, señales de alerta temprana y criterios de cumplimiento verificables—, manteniendo cada recomendación vinculada a los nodos, extractos y testimonios que la respaldan, sin borrar la versión previa ni ocultar las discrepancias entre actores. El agente de generación visual ensambla el dossier: grafo de red de actores (poder de bloqueo, rol puente), línea de tiempo de acciones colectivas (acuerdos solo sostenidos con municipio presente y cumpliendo), mapa de calor de conflicto (veda y permisos como temas bisagra) y diagrama Sankey de flujo de evidencia usada y no usada.

**Paso 4\. Validación humana, sellado y auditoría.** Toda opción es una «propuesta» hasta validación humana. El agente de validación sella cada ajuste con nombre, fecha y justificación —sin ese sello, ningún nodo entra al KAG—. El sello tiene campos: quién valida, cuándo, por qué, con qué evidencia, con qué grado de confianza. El sello puede revocarse si entra nueva evidencia; el nodo se versiona. El agente de auditoría registra la procedencia algorítmica completa: qué agente hizo qué, con qué fuente, con qué versión del modelo, con qué prompt. Sin auditoría, no hay trazabilidad.

**Paso 5\. Chequeo de uso novedoso y prueba independiente.** La modificación no puede confirmarse con la misma evidencia que se usó para construir la propuesta original. El agente de validación calcula el mapa de uso novedoso: qué evidencia se usó para construir, qué evidencia quedó sin usar, qué proporción es independiente. El constructo candidato («cumplimiento condicionado por reciprocidad») queda marcado para prueba independiente fuera de muestra. La validación cruzada es el estándar por defecto; cuando no hay partición limpia, se exigen predicciones intersectoriales no usadas en la construcción. El piloto se diseña como prueba discriminante: en una caleta se implementa con reciprocidad (co-monitoreo, trato justo), en otra sin reciprocidad (fiscalización pura); la comparación testea cuál hipótesis se sostiene. Los números del informe: de los 14 estudios peruanos sobre pesca artesanal, 11 apoyan la hipótesis relacional y 3 la individual; la predicción relacional se cumple en 41 de 47 casos, la individual en 19 de 47; 23 testimonios, 6 faenas observadas, 4 asambleas, 12 actas, 7 resistencias hermenéuticas registradas, 14 citas verificadas del constructo.

**Paso 6\. Simulación de escenarios y dossier visual.** El agente de simulación usa los perfiles longitudinales de actor y los constructos candidatos para modelar los tres diseños de intervención. El agente de generación visual ensambla el dossier visual de negociación: grafo de red de actores (Asociación B con alta capacidad de bloqueo físico sobre el desembarcadero, municipio como puente estructural entre ministerio y caleta), línea de tiempo de acciones colectivas (los acuerdos solo se sostuvieron cuando el municipio estuvo presente y cumplió), mapa de calor de conflicto (veda y permisos como temas bisagra), diagrama Sankey (evidencia usada y no usada). El dossier se proyecta en la mesa de diálogo.

**Paso 7\. Agenda estructurada de diálogo, simulación de posiciones y opciones de consenso.** A partir del mapa de constructos, el sistema genera la agenda: qué puntos son sinonimia genuina (no requieren discusión), qué puntos son sinonimia falsa (requieren aclaración: «resiliencia» no es «aguante», «formalización» no es «legitimidad», «capacitación» no es «respeto de usos y acuerdos de faena»), qué puntos son complementarios (requieren articulación) y qué puntos son conflictivos (requieren negociación). El agente de simulación modela qué diría cada actor ante cada opción, a partir de sus intereses mapeados y su historial. El sistema propone opciones de consenso donde los constructos se solapan y señala los conflictos genuinos donde el diálogo es el único camino. El agente de generación documental produce el dossier de defensa para el funcionario: mapa validado, advertencias de invalidez, testimonios organizados, trazabilidad algorítmica completa. Y el plan de contingencia: si el piloto falla, qué se aprende, cómo se comunica, quién asume la responsabilidad.

**Paso 8\. Arbitraje si hay disputa.** Si hay disputa sobre la clasificación de un par de constructos o sobre el alcance de una modificación, se activa el comité de arbitraje con representación regional y disciplinar. El comité tiene 24 miembros, revisa en 15 días, vota 18 a 6, publica la decisión con razones y derecho de apelación. Ningún comité puede tener mayoría de instituciones del Norte global. Se garantiza visibilidad protegida a las categorías minoritarias: cuotas en el grafo, peso mínimo, período de gracia de tres años. El arbitraje escala con certificación de árbitros, protocolos públicos y representación regional en cada caso.

**Paso 9\. Versionado, no borrado y trazabilidad de discrepancias.** La versión previa se preserva. Las discrepancias entre actores no se ocultan. Cada nodo del KAG tiene timestamp, procedencia y versión. Cada arista tiene tipo, evidencia y confianza. El agente de auditoría registra cada operación. Si mañana trasladan al especialista, el historial, los perfiles y la trazabilidad permanecen en la oficina. La memoria no se pierde con la rotación.

**Paso 10\. Revisión viva, caso vivo e institucionalización.** El caso no termina en un informe. Se vuelve caso vivo: la revisión viva del constructo se actualiza sola, conecta con otras caletas artesanales del país y de Chile, Ecuador y Colombia, y con investigadores de otros países que trabajan pesca artesanal. El especialista recibe notificaciones cuando aparece un caso similar, una nueva resistencia o una nueva evidencia. El caso se publica en revista arbitrada, se presenta en conferencia, se somete a peer review. La institucionalización incluye: más presupuesto (el piloto alimenta el siguiente ciclo presupuestal, CEPLAN incorpora la evidencia en el PESEM y el PDRC, el PPoR incluye el programa con indicadores y el KAG como medio de verificación), confianza de autoridades de alto nivel (el vice-ministro recibe informe trimestral con trazabilidad, el ministro cita el caso en Consejo de Ministros, el viceministro de otro sector pide replicar), influencia en otros ministerios (oficinas de prevención de conflictos de MINSA, MINEDU, MIDAGRI, MINAM y PCM adoptan el modelo, mesa interministerial de prevención con evidencia compartida), red de agentes de cambio (funcionarios innovadores de distintos ministerios y gobiernos regionales se capacitan, comunidad de práctica, replicación), espacios de diálogo (mesas regionales de prevención, mesas de diálogo multiactor, coordinación con sociedad civil), instrumento normativo (directiva o resolución que institucionaliza el sistema y la Guía), formación (SERVIR y ENAP incorporan el sistema, CEPLAN lo incorpora en formación de planificadores), compromisos de Gobierno Abierto (apertura de datos, veeduría ciudadana). La Guía de Prevención y Gestión de Conflictos Sociales se institucionaliza: embebida como protocolo y agente, aplicada por agentes, con uso registrado, comunidad de práctica y evidencia de efectividad. La memoria queda en el grafo, no en la cabeza del empleado.

## 

**Agentes.** El sistema tiene once agentes: orquestador (descompone la consulta, asigna tareas, coordina dependencias, consolida resultados), perfilamiento de actores (Capa 0: grafo temporal de organizaciones, consistencia declaración-acción, posición de red, detección de anomalías), recuperación (Capa 1: búsqueda multisemántica y multilingüe sobre siete tipos de evidencia), extracción \+ Auto-CAQDAS (Capa 2: segmenta citas, codifica unidades de sentido, clasifica en cinco tipos de extracción, registra espacio negativo, marca todo como propuesta), formación de constructos (Capa 3: mínimo tres extractos heterogéneos, definiciones operativas, leyes de correspondencia, distinción significado excedente/variable interviniente, capa hermenéutica), clasificación (Capa 4: protocolo de tres pasos, cuatro categorías), simulación (modela escenarios sobre casos históricos independientes), generación visual (grafo de red, línea de tiempo, mapa de calor, Sankey, matriz de comparación, dashboard de equivalencia), generación documental (informe diferenciado por audiencia, dossier de negociación, tablas comparativas, resúmenes ejecutivos), validación (sella cada ajuste, marca propuestas, registra nombre/fecha/justificación), auditoría (registra procedencia algorítmica completa). El LLM no genera desde cero: genera sobre el grafo. El KAG recupera estructura, no solo documentos.

**Tipos de evidencia.** Siete: académica primaria (artículos, libros, tesis, ponencias, preprints, informes técnicos, literatura gris), académica secundaria (revisiones sistemáticas, meta-análisis, estados del arte, manuales), cualitativa de campo (testimonios, etnografías, estudios de caso, historias de vida, observación participante), documental y archivística (documentos legales, actas, registros administrativos, correspondencia, archivos históricos), estadística y datos secundarios (censos, encuestas, registros administrativos cuantitativos, series de tiempo), conocimiento local y tradicional (usos, acuerdos de faena, normas consuetudinarias, saberes transmitidos oralmente), trazas materiales y digitales (datos proxy, registros de plataformas, huellas de actividad). La app distingue evidencia de afirmación: no trata una fuente como evidencia directa, sino las afirmaciones que contiene como candidatas a extracción.

**Tipos de extracción.** Cinco: indicador cuantitativo (con procedimiento de medición), señal cualitativa (testimonio, observación, categoría nativa), referencia teórica (constructo citado de otra fuente), afirmación causal (mecanismo propuesto), afirmación normativa (deber ser, no ser). La app no trata los cinco tipos como equivalentes.

**Formación de constructos.** Mínimo tres extractos de distinta naturaleza por constructo. Definición operativa completa: nombre, qué se observa, condiciones de aplicación, indicadores cuantitativos y cualitativos, leyes de correspondencia. Distinción entre constructo con significado excedente (genera predicciones intersectoriales que desbordan los datos que lo originaron) y variable interviniente (solo resume datos observados). Capa hermenéutica obligatoria: qué significa la práctica para los actores, en qué lengua, en qué contexto. Declaración de evidencia usada y evidencia no usada. Prohibición de constructos ad hoc (post-facto declarados).

**Clasificación.** Protocolo de tres pasos: comparación de indicadores, comparación de predicciones intersectoriales, búsqueda de evidencia de uso novedoso que discrimine. Cuatro categorías: sinonimia genuina (mismos indicadores, mismas predicciones, sin evidencia que discrimine), sinonimia falsa (misma etiqueta, distintos indicadores), complementariedad inter-nivel (mismo mecanismo en niveles distintos: disposicional, psicológico, neural; individual, organizacional, institucional), constructos independientes. Validación humana de la clasificación con nombre, fecha y justificación. Arbitraje para disputas.

**Reglas.** Uso novedoso (la evidencia usada para construir no cuenta como confirmación; el mapa de uso novedoso es obligatorio). Independencia analítica entre indicadores (si dos indicadores son analíticamente dependientes, se fusionan o se rechaza el constructo). Métrica de unificación (cuántas premisas independientes introduce, cuánta evidencia cubre; si no reduce premisas ni aumenta cobertura, se marca como complejidad innecesaria). Preservación estructural (los constructos viejos persisten como casos límite de los nuevos si el nuevo incluye las predicciones exitosas del viejo y añade algo estrictamente mejor). Validación de proxies (los datos proxy solo se aceptan con comparación con un indicador directo en una submuestra o justificación teórica explícita del mecanismo). Verificación primero (todo output de IA se marca como propuesta hasta validación humana). Meta-inducción ponderada (la visibilidad y los recursos se asignan según éxito predictivo y explicativo acumulado, no según institución, idioma o prestigio). Protección de la minoría innovadora (los constructos de bajo peso pero alta promesa se mantienen visibles durante tres años). Representación regional en gobernanza (ningún comité puede tener mayoría de instituciones del Norte global). Transparencia algorítmica (todos los algoritmos son públicos, auditables y versionados).

**Los tres límites.** Zona ciega (incertidumbre radical: un El Niño fuerte, una nueva veda sin precedente, un cambio normativo sin datos históricos; la app no puede predecir porque no hay datos de entrenamiento; el especialista lo registra como «zona ciega» y la decisión se toma con juicio humano, no con ficha). Problema de poder (justicia epistémica: el comité puede tener representación de la costa, pero el presupuesto y la decisión final siguen en Lima; el especialista escribe: «La interoperabilidad sin justicia epistémica es una forma sofisticada de colonialismo metodológico»; la app lo registra como resistencia hermenéutica de nivel 4). Problema del sentido (la app puede registrar que la veda se cumple si hay reciprocidad, pero no puede capturar del todo qué significa la reciprocidad en la caleta —obligación con los ancestros, con el mar, con la comunidad—; el especialista anota: «La app puede medir el cumplimiento; no puede medir la obligación»).

**La Guía.** La «Guía de Prevención y Gestión de Conflictos Sociales» de PRODUCE, hecha por el liderazgo de un par de empleados que querían traer estandarización, sintetiza metodología de consultoría y academia: formatos, matrices, protocolos. Su uso está limitado a la buena intención del servidor público. Cuando esos empleados salgan, la Guía cae en el olvido. El KAG resuelve esto: embebe la Guía como protocolo y agente; el agente de extracción aplica las matrices, el agente de clasificación aplica los protocolos, el agente de validación exige los formatos. La memoria queda en el grafo. El sistema registra el uso: cuántos casos pasaron por la Guía, qué matrices se aplicaron, qué resultados se obtuvieron. Eso genera evidencia de efectividad que justifica su institucionalización formal (resolución que la vuelva obligatoria), su incorporación en formación (SERVIR, ENAP) y su difusión a las oficinas de prevención de otros ministerios.

**El problema del cemento.** Las autoridades regionales piensan en cemento: carreteras, puertos, trochas. El valor de la app es invisible: evidencia, equivalencia de constructos, perfiles de actor. El sistema traduce el valor epistémico a lenguaje fiscal: «evitar un conflicto de 2,3 millones de soles es financiar tres kilómetros de trocha». Produce «estudios de preinversión» que justifican el cemento: el piloto es un estudio que genera evidencia para el expediente técnico del proyecto de infraestructura, y el dossier visual muestra al gobernador regional qué se ahorra en conflicto y qué se puede invertir en puerto. Se alinea con el planeamiento estratégico de CEPLAN: la evidencia del KAG alimenta el PDRC y el PESEM, que a su vez justifican el presupuesto. El sistema no compite con el cemento: lo financia con lo que evita.

**Funciones activas de soporte.** Agenda estructurada de diálogo (qué puntos son sinonimia genuina, falsa, complementarios, conflictivos). Simulación de posiciones de stakeholders (qué diría cada actor ante cada opción). Opciones de consenso (dónde los constructos se solapan, dónde están los conflictos genuinos). Dossier de defensa para el funcionario (mapa validado, advertencias de invalidez, testimonios organizados, trazabilidad algorítmica completa). Plan de contingencia (si el piloto falla, qué se aprende, cómo se comunica, quién asume la responsabilidad).

**Gobernanza y equidad.** Comité de arbitraje con 24 miembros, representación regional y disciplinar, revisión en 15 días, votación 18 a 6, publicación con razones y derecho de apelación. Visibilidad protegida a categorías minoritarias: cuotas en el grafo, peso mínimo, período de gracia de tres años. Equidad Norte-Sur: cuotas de constructos del Sur en el grafo, revisión por pares regional, validación de equivalencias por hablantes nativos, financiamiento para la participación de actores locales en la validación. La equidad no es un adorno: es una condición de validez. Un constructo validado solo en Lima no es un constructo nacional.

**Escalamiento y publicación.** El arbitraje escala con certificación de árbitros, protocolos públicos y representación regional en cada caso. El caso se replica a otras caletas y regiones: PRODUCE licencia la app para tres regiones más; la UNESCO lo incluye en su catálogo; el funcionario presenta en foro internacional; la OAIPCS lo institucionaliza. El caso se publica en revista arbitrada, se presenta en conferencia, se somete a peer review. Se defiende con los datos del piloto: 14 estudios peruanos, 11 apoyan la hipótesis relacional y 3 la individual; la predicción relacional se cumple en 41 de 47 casos, la individual en 19 de 47; 23 testimonios, 6 faenas observadas, 4 asambleas, 12 actas, 7 resistencias hermenéuticas registradas, 14 citas verificadas del constructo.

**Sociedad civil y veeduría.** El KAG contiene información sobre organizaciones sociales. Para que no sea instrumento de vigilancia: protocolo de consentimiento, derecho al olvido organizacional, veeduría ciudadana, datos abiertos con anonimización, estándares de interoperabilidad (DCAT, JSON-LD, [schema.org](https://schema.org/)). Se incorporan actores de otras instituciones de nivel local y nacional: defensorías, contralorías, organizaciones de sociedad civil, universidades, colegios profesionales. La veeduría no es un obstáculo: es una condición de legitimidad.

**Nuevos tipos de evidencia.** Imágenes satelitales, sensores, datos de plataformas, redes sociales. Cada tipo tiene su regla de validación de proxy: comparación con un indicador directo en una submuestra, o justificación teórica explícita del mecanismo. Las imágenes satelitales de esfuerzo pesquero se validan contra observación en faena; los datos de plataformas se validan contra encuestas; los sensores se validan contra registros administrativos. La evidencia heterogénea no se confunde con indicador: se tipifica y se valida.

**CEPLAN y académicos nacionales.** CEPLAN usa el sistema para análisis prospectivo, planeamiento estratégico (PESEM, PDRC), monitoreo de indicadores y articulación entre niveles de gobierno. Los académicos lo usan para revisión de literatura, equivalencia de constructos, revisiones vivas, publicación y validación. El sistema se convierte en infraestructura nacional de memoria epistémica: conecta al especialista de PRODUCE con el planificador de CEPLAN, al teórico aislado con el funcionario público, al pescador anciano con el académico. La comunidad de teorizadores que se entiende no es un ideal: es una función del sistema.

**Institucionalización.** Más presupuesto (el piloto alimenta el siguiente ciclo presupuestal; CEPLAN incorpora la evidencia en el PESEM y el PDRC; el PPoR incluye el programa con indicadores, medios de verificación y el KAG como fuente). Confianza de autoridades de alto nivel (el vice-ministro recibe informe trimestral con trazabilidad; el ministro cita el caso en sesión de Consejo de Ministros; el viceministro de otro sector pide replicar el modelo). Influencia en otros ministerios (oficinas de prevención y gestión de conflictos sociales de MINSA, MINEDU, MIDAGRI, MINAM y PCM adoptan el modelo; mesa interministerial de prevención con evidencia compartida). Red de agentes de cambio (funcionarios innovadores de distintos ministerios y gobiernos regionales se capacitan; comunidad de práctica; replicación). Espacios de diálogo (mesas regionales de prevención, mesas de diálogo multiactor, espacios de coordinación con sociedad civil). Instrumento normativo (directiva o resolución que institucionaliza el sistema y la Guía como práctica obligatoria). Formación (SERVIR y ENAP incorporan el sistema; CEPLAN lo incorpora en formación de planificadores). Compromisos de Gobierno Abierto (apertura de datos, veeduría ciudadana). La Guía institucionalizada: aplicada por agentes, con uso registrado, comunidad de práctica, evidencia de efectividad. La sostenibilidad política a través de cambios de gobierno: instrumento normativo, línea presupuestal, comunidad de práctica, formación de funcionarios, compromisos de Gobierno Abierto. El sistema no depende de un ministro, un viceministro o un sponsor: depende de una infraestructura y de una comunidad. Si cambia el gobierno, el KAG sigue; si rotan los funcionarios, la memoria sigue; si cambia el sponsor, la evidencia sigue. Eso es la institucionalización.

**Riesgos.** Captura por el sponsor (el sponsor puede querer usar el KAG para fines políticos; se mitiga con auditoría, veeduría, transparencia). Sesgo algorítmico (los embeddings y clasificadores pueden reproducir sesgos; se mitiga con auditoría, validación humana, representación regional). Uso político del KAG (el KAG puede ser instrumento de vigilancia; se mitiga con consentimiento, derecho al olvido, veeduría). Dependencia de un solo funcionario (el sistema puede depender del especialista; se mitiga con formación, comunidad de práctica, institucionalización). Vigilancia organizacional (el KAG contiene información sensible; se mitiga con protocolo de datos, anonimización, veeduría).

**KPIs.** No son lo central mientras no se demuestre la necesidad técnica y la relevancia política —la confianza y la amistad de la oficina con los altos funcionarios—. Lo central es la institucionalización: que el sistema sobreviva al especialista, al sponsor y al gobierno de turno. Los KPIs de éxito, cuando se midan: número de constructos validados, reducción de conflictos, cumplimiento de compromisos, tiempo de negociación, satisfacción de actores, adopción por otros funcionarios.

**Presupuesto.** 45 mil soles: 10 mil app, 35 mil campo y sistematización. Costo de la intervención fallida que se evitó: 2,3 millones de soles en tres años. ROI estimado 10 a 1\.

**Marco legal.** Resolución de la OAIPCS que autoriza el piloto de tres meses con evaluación independiente; segunda resolución para la fase de implementación de doce meses; directiva o resolución que institucionaliza el sistema y la Guía; convenio con UNESCO para el catálogo de casos demostrativos.

**Línea de tiempo.** Año 1: piloto de tres meses, fase de implementación de doce meses, publicación del caso. Año 3: escalamiento regional (tres regiones más), certificación de árbitros, comunidad de práctica. Año 5: institucionalización nacional (directiva, PPoR, CEPLAN, SERVIR, ENAP), influencia en otros ministerios. Año 10: exportación regional (Chile, Ecuador, Colombia), contribución a UNESCO, modelo global.

**Valor agregado frente a Google y trabajo manual.** Detección de equivalencia de constructos a través de lenguas y jergas de forma rutinaria, sistemática y multilingüe. Mapa del espacio negativo: qué evidencia existe y no usaste, porque Google no tiene memoria de tu proceso de construcción. Clasificación estructural con protocolo explícito y justificación trazable, no solo recuperación de documentos. Auditabilidad del razonamiento: otro investigador reconstruye, critica, mejora. Acumulación entre usuarios: el grafo crece con cada validación. Detección sistemática de falacias de jerga y de homónimo a escala. Iteración rápida sobre marcos alternativos en una tarde en lugar de meses. Estandarización de revisiones para que sean comparables y acumulativas. La fórmula honesta: la app hace a escala, entre lenguas, con auditabilidad y con acumulación, lo que un humano puede hacer parcialmente, monolingüe, opacamente y una sola vez. No reemplaza al humano. Lo amplifica donde el humano es estructuralmente débil: escala, memoria, multilingüismo, auditabilidad y acumulación. En el caso PRODUCE, amplifica al especialista donde el sectorista es débil: memoria longitudinal de todas las organizaciones, cálculo de consistencia declaración-acción, análisis de red en tiempo real, simulación de escenarios y dossier visual en minutos.

**Ancla personal.** El especialista creció en una caleta artesanal del norte. Su padre fue pescador artesanal. Su mentor fue un sectorista veterano que le enseñó, en una libreta de campo que todavía conserva, que «la faena no se manda, se coordina» y que «la veda no se cumple por multa, se cumple por trato». Vio fracasar la receta en el norte: un programa de «resiliencia» medido con encuestas respondidas a desgano, un discurso de «empoderamiento» sin entender que la faena se organiza por reciprocidad, un cronograma que ignoró la asamblea. Quiere adaptar una parte del requerimiento, no copiarlo. La app le da visibilidad, citación, colaboraciones. El mandato original de UNESCO —una comunidad de teorizadores que se entienda— se cumple no por un informe, sino por una infraestructura que conecta al especialista de PRODUCE con el teórico aislado, al funcionario de CEPLAN con el investigador de provincia, al pescador anciano con el académico de la capital.

**Cierre.** El especialista abre la ficha del caso en la app. Ve los números actualizados: 23 testimonios, 7 resistencias hermenéuticas, 41 predicciones verificadas, 14 citas del constructo, 6 investigadores en 3 regiones. Cierra la laptop. Piensa en la caleta, en los pescadores, en lo que falta. Piensa en su padre, en su mentor, en la libreta de campo que ya no necesita porque la memoria está en el grafo. La app no le dio a la caleta la razón que merecía en vida. Le dio algo más extraño y más duradero: una ficha que se actualiza sola, que se cita en documentos públicos, que conecta su faena con otras faenas del litoral. Y que sobrevive a la rotación, al cambio de gobierno y al olvido.

### **B) Aplicación del caso en Piura: PIP Laboratorio de SANIPES en Sechura (CUI N.° 2287962\)**

El caso del **PIP Laboratorio SANIPES en Sechura (CUI N.° 2287962\)**, en el Asentamiento Humano (AH) Nueva Esperanza (Piura), ilustra cómo el sistema toma el diagnóstico situacional y de riesgos sociales y produce modificaciones concretas a la estrategia de intervención frente a un escenario de alta tensión y múltiples frentes abiertos:

* **Contexto y conflicto acumulado en el predio:** El terreno destinado al laboratorio de SANIPES registra ocupación informal vinculada al mercado «La Paradita» desde marzo de 2023 (tras desplazamientos por inundaciones), con un colectivo que se dividió entre comerciantes que permanecieron en el predio (\~50 inicialmente, superando luego los 100 comerciantes en dos turnos con techo metálico, asesoría legal y rondas) y un grupo reubicado (\~32 comerciantes) en el espacio vinculado al AH San Martín / ex terreno parroquial, con proyección de traslado hacia el nuevo mercado (con horizonte de obra/plazos hacia 2027). A ello se suman cuatro intentos previos de recuperación/desalojo sin consolidación efectiva, fricción o distancia en la relación con la Municipalidad Provincial de Sechura, presencia de ambulantes en los alrededores y temor/rechazo de vecinos de Nueva Esperanza (Etapas I y II) ante la palabra «laboratorio» por percepción de químicos peligrosos, contaminación y pérdida de un espacio percibido de uso/beneficio comunitario.  
* **Matriz de escenarios de viabilidad y control predial:** El sistema organiza la lectura estratégica evaluando dos ejes —**Viabilidad social ($VS$)** (ausencia de oposición vecinal capaz de interrumpir construcción u operación) y **Área controlada ($AC$)** (disponibilidad de suelo suficiente sin reducción por nuevas ocupaciones)— en cuatro cuadrantes:  
  * **E1 — Ejecución viable ($VS=1,AC=1$):** Escenario objetivo de construcción y operación sin interrupciones, condicionado a acuerdos de reubicación o no expansión con comerciantes y a aceptación/ausencia de bloqueo vecinal.  
  * **E2 — Viabilidad sin control predial ($VS=1,AC=0$):** Riesgo de reducción del área útil por expansión de comerciantes, ingreso de ambulantes o retorno de grupos reubicados (por ejemplo, ante el vencimiento de plazos o cambios de gestión/acuerdos).  
  * **E3 — Predio controlado, obra bloqueada ($VS=0,AC=1$):** Escenario engañoso en el que se recupera o delimita el predio pero persiste el rechazo o bloqueo vecinal (con antecedentes comparados como Cachimayo o casos de plantas/infraestructura con rechazo local), generando paralizaciones, ampliaciones de plazo y sobrecostos.  
  * **E4 — Conflicto en dos frentes ($VS=0,AC=0$):** Escenario de alto costo y conflictividad donde persiste o crece la ocupación y se mantiene la oposición vecinal.

### **C) Modificaciones propuestas a la intervención sobre el terreno y el entorno**

A partir de los riesgos y factores habilitantes mapeados en el caso de Sechura, el sistema traduce el diagnóstico en **modificaciones operativas** sobre cómo abordar el predio, el relacionamiento comunitario y la articulación institucional:

1. **Sustituir la lógica de recuperación aislada o exposición puramente técnica por una secuencia condicionada a factores habilitantes:** En lugar de avanzar directamente con desalojo o maquinaria/cercado sin clima social previo ni alternativa clara para los comerciantes, se condiciona el avance físico a atender tres factores habilitantes: **anular la narrativa de contaminación** (con información clara, disipación de rumores y traducción al lenguaje local, evitando charlas técnicas desconectadas o talleres con escasa convocatoria), **gestionar la percepción de desposesión y falta de beneficio local** (visibilizando qué implica realmente el proyecto y articulando trade-offs/beneficios concretos para la comunidad) y **frenar o revertir la reducción de suelo útil** (mediante acuerdos de no expansión con la junta directiva de comerciantes y coordinación multinivel para evaluar alternativas de reubicación).  
2. **Diferenciar la estrategia por actor y ruta crítica en el grafo de intervención:**  
   * **Con vecinos del AH Nueva Esperanza (Etapas I y II):** Abrir contacto temprano con dirigencias para recoger dudas sobre el laboratorio, contrarrestar temores de químicos/olores y la percepción de pérdida de uso comunitario, y medir clima social antes de fases críticas de obra.  
   * **Con comerciantes de «La Paradita» (Nueva Esperanza) y grupos vinculados / ambulantes:** Distinguir la defensa del sustento/trabajo frente a la ocupación indefinida, trabajar acuerdos de contención espacial y evaluar rutas de reubicación articuladas, monitoreando señales como nuevas estructuras, incorporación de ambulantes, dinámica de comerciantes reubicados en San Martín o cambios de gestión municipal/dirigencial.  
   * **Con actores estatales y locales (Municipalidad Provincial de Sechura, Subprefectura, SANIPES, GORE, Consejo de Maricultores):** Promover espacios de coordinación multinivel que aborden competencias de zonificación/reubicación, mediación territorial y alineamiento de mensajes, evitando que el conflicto se capture en coyunturas electorales o quede sin interlocución activa.  
3. **Incorporar alertas tempranas y criterios verificables de transición:** Vincular cada línea de modificación a señales observables —convocatorias o mensajes adversos en redes y con informantes clave, intentos de ampliar ocupación o instalar nuevas estructuras, rumores de desalojo o cambios en juntas/gestiones— y a criterios de verificación (reducción de percepción de riesgo en mediciones de clima social, conformidad o menor oposición vecinal y delimitación/acuerdos de no expansión efectiva) antes de escalar a las siguientes etapas de ejecución.

### **D) Trazabilidad y memoria acumulativa en el KAG**

Cada propuesta generada o modificada queda registrada en el KAG con su **versión**, **supuestos de partida**, **evidencia de soporte** (actas, entrevistas, mapas de actores, antecedentes comparados), **desacuerdos o vacíos de información pendientes de triangulación** y **resultado posterior en campo**. De este modo, si el escenario cambia en Sechura o se replica la lección en otro proyecto de infraestructura o equipamiento en Piura o en el litoral, el sistema conserva tanto **qué se propuso modificar** como **por qué se modificó y qué ocurrió después**.

#### **🔮 Separación estricta de contratos por perfil institucional (Un solo dataset, cinco responsabilidades)**

La arquitectura objetivo resuelve las exigencias operativas y políticas de cinco perfiles institucionales sin fragmentar ni duplicar la base de datos física, apoyándose en la tríada de control **nivel de clasificación (0 a 5\) \+ nivel de confianza \+ validación humana obligatoria**:

- **Campo / Puntos Focales (*Field*):** Fricción mínima de captura para evitar la fatiga de registro territorial; ingesta optimizada para escritura rápida de reportes y mensajes desde territorio con normalización y estructuración asistida en segundo plano.  
- **Analista OAIPCS / Científico de Datos (*Analyst*):** Acceso completo a la vista técnica detallada (*Office View*), cadenas íntegras de procedencia documental, consultas bitemporales y bandeja de revisión humana (*Human-in-the-Loop \- HITL*) con facultad de edición y sobrescritura auditada.  
- **Dirección OAIPCS (*Director*):** Supervisión proactiva del cumplimiento de plazos de escalamiento (ventanas de 24 h, 48 h y 72 h) y emisión oportuna de reportes preventivos mediante vistas orientadas a alertas tempranas de vencimiento de SLA.  
- **Alta Dirección (*Executive* \- Ministro / Viceministros):** Acceso a una vista ejecutiva dedicada (*Minister View*) concebida como un contrato de salida independiente —y no como un simple recorte de la vista técnica—, con síntesis acotada, respaldo documental verificado, indicador obligatorio de contexto normativo (*Lente de Política*), doble filtro de verificación (*Critic \+ Guardrail*) y tableros precalculados para evitar afirmaciones causales sin sustento.  
- **Actores Externos y Transparencia (*External* \- PCM/SGSD, otros sectores, solicitudes Ley N.° 27806):** Aplicación estricta de políticas restrictivas a nivel de fila (*RLS RESTRICTIVE*), aislamiento de datos personales identificables (PII) y exposición exclusiva mediante adaptadores de interoperabilidad controlados, sin acceso directo a esquemas internos.

#### **🔮 Gobernanza de IA, guardrails normativos y supervisión humana (HITL)**

Toda capacidad de extracción, síntesis o priorización asistida por inteligencia artificial en AVISA se rige por la **Ley N.° 31814** (Ley que promueve el uso de la inteligencia artificial en favor del desarrollo económico y social del país), su Reglamento (**D.S. N.° 115-2025-PCM**), la **Ley N.° 29733** (Protección de Datos Personales) y la **Ley N.° 27806** (Transparencia y Acceso a la Información Pública):

- **Supervisión humana obligatoria (*Human-in-the-Loop*):** Ningún candidato extraído o recomendación generada por IA modifica automáticamente las tablas operativas ni se difunde a decisores sin revisión y aprobación explícita de un funcionario autorizado.  
- **Bitácora inmutable y control de costos:** Cada ejecución de procesamiento asistido registra el modelo utilizado, el insumo de origen (heredando automáticamente el nivel máximo de clasificación de sensibilidad), el usuario solicitante, el consumo de recursos frente a topes institucionales y el resultado de la validación humana.  
- **Guardrails sectoriales y de derechos fundamentales:** Incorporación de reglas verificables de cumplimiento normativo (estándares ambientales ECA para Agua, trazabilidad CITES/VUCE, rotación obligatoria de contexto normativo en resúmenes ejecutivos) y **Guardrail de Presunción de Inocencia**, prohibiendo expresamente almacenar antecedentes penales individuales o etiquetar actores sociales sin sentencia firme, limitando cualquier análisis de seguridad territorial a patrones agregados por caleta o zona geográfica.

#### **🔮 Hoja de ruta modular de despliegue e institucionalización normativa**

La implementación evolutiva posterior a la entrega v1.2 se estructura en bloques modulares incrementales con criterios verificables de entrada y salida:

- **Bloque A · Consolidación de Núcleo, Seguridad e Interoperabilidad Base:** Reconciliación e ingesta histórica completa de matrices previas, catálogo georreferenciado de caletas, desembarcaderos y parques industriales, integración SSO/RBAC con OGTI, auditoría de lectura/escritura y plan de transición controlado con respaldo de reversión (*rollback*).  
- **Bloque B · Capa Analítica, Salida Dual e Inteligencia Sectorial:** Implementación del grafo bitemporal con monitoreo de carga humana desde el primer mes, motor real de extracción documental (`CT-02`), contrato dual *Office View / Minister View*, Mapeo de Poder / Redes de Actores (**MACTOR**), formulación y seguimiento de Planes de Acción Rápida (**PAR**), transcripción/ingesta multimodal (**MP3** y normativa), y módulos temáticos prioritarios: alerta temprana por reglas y puntajes auditables (`M1`), estimación de impacto económico sectorial con anexo metodológico (`M2`), trazabilidad productiva y comercial (`M7`), exportación anonimizada conforme a transparencia (`M9`), evaluación post-resolución de acuerdos (`M10`) y subcapas de Compras a MYPErú (`M11`), calidad hídrica-sanitaria y CITES.  
- **Bloque C · Simulación Avanzada (Condicional):** Incorporación progresiva de análisis de escenarios *What-if* (`M5a`) y modelamiento estocástico (`M5b`), condicionada a la madurez de los datos históricos y a la disponibilidad de infraestructura elástica institucional.  
- **Condición habilitante e institucionalización:** Conforme a la **Sexta Disposición Complementaria Final** de los Lineamientos de Prevención y Gestión de Conflictos Sociales en el Sector Producción, el despliegue operativo de la RED-RADAR PRODUCE en el sistema opera transitoriamente bajo el Protocolo de Alertas Preventivas de la SGSD (`R.S.G.S.D. N.° 022-2023-PCM/SGSD`) hasta la aprobación del documento normativo específico de organización y funcionamiento de la RED-RADAR por parte de PRODUCE, verificando asimismo los plazos sectoriales derivados de la **R.M. N.° 242-2026-PCM** para la conformación y seguimiento de espacios de diálogo.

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

- ~~**Módulo de Compromisos:** verificar que las estructuras de datos y las vistas se ajusten a los cuatro estados del compromiso calculados desde sus hitos, considerando que los hitos no tienen plazo.~~ **Confirmado:** los hitos no llevan fecha ni plazo; el estado del compromiso se calcula desde el estado de sus hitos.  
- ~~**Eliminación de las columnas Fuente, Fecha y Plazo del listado de compromisos:** confirmar con OAIPCS el reemplazo de estas columnas (vigentes en la versión 1.1) por el nuevo modelo de hitos y estados antes de implementar el listado definitivo.~~ **Confirmado:** se retiran Fuente, Fecha y Plazo del listado; la ficha del compromiso conserva esos datos en «Datos del compromiso».  
- ~~**Control de roles de escritura de hitos:** definir si sólo el sectorista OAIPCS podía escribir el estado de los hitos.~~ **Decidido:** escriben los hitos todos los roles con permiso para editar compromisos (`core.roles.puede_editar`); la RLS de `core.hitos_compromiso` sigue siendo la última barrera.  
- **Campo "Naturaleza" en el registro de compromisos (Bloque 3):** la OAIPCS debe confirmar este campo antes de incorporarlo al formulario y al esquema de la base de datos.  
- **Tratamiento de compromisos históricos sin espacio de diálogo:** confirmar si la relación con el espacio de diálogo (`MD-<año>-<NNNN>`) puede ser nula únicamente en los registros migrados desde matrices históricas.  
- **Validación de control de calidad de la propagación inversa en compromisos:** validar en pruebas de control de calidad que el cambio manual del compromiso hacia Vigente\_Vencido o Vigente\_Pendiente preserve estrictamente los hitos en estado Cumplido y Desestimado, afectando únicamente a los hitos abiertos.  
- ~~**Catálogo de Prioridad de Alerta (4 filas) y matriz de destinatarios:** confirmar formalmente con OAIPCS las cuatro filas del catálogo de Prioridad de alerta —(1) Crítica (≤ 24 h, Ministro), (2) Alta (24–48 h, Ministro con Viceministros y Secretaría General en copia), (3) Media (≤ 72 h, Viceministros, Secretaría General y jefaturas de gabinete) y (4) Seguimiento (sin plazo, sin grado de gravedad)— junto con la regla de aprobación obligatoria de la Dirección OAIPCS en todos los niveles con plazo.~~ **Decidido:** la interfaz de alertas muestra únicamente el **riesgo de escalamiento** (Alto, Moderado, Bajo); el catálogo de prioridad queda como dato interno.  
- ~~**Trazabilidad con los 17 anexos de la Guía institucional:** verificar explícitamente con OAIPCS la matriz de mapeo de los 17 formatos oficiales de la Guía de Prevención y Gestión de Conflictos Sociales en el Sector Producción frente al modelo de datos de AACC, precisando qué anexos quedan cubiertos directamente en esta entrega y cuáles corresponden a módulos posteriores.~~ **Decidido:** la matriz de los 17 anexos vive en una vista propia (`/anexos`) dividida por secciones, con descarga en Excel de los instrumentos disponibles; se retiran los botones de las matrices de las vistas existentes.  
- **Constancia de decisión sobre la taxonomía de estados de Compromisos y descarte de interoperabilidad con SESIGUE:** dejar documentado como acuerdo funcional cerrado que AVISA-PRODUCE adopta la máquina simplificada de cuatro estados calculados por hitos (Vigente\_Pendiente, Vigente\_Vencido, Cumplido sin exigencia documental en hitos, y Desestimado) por resultar más operativa y adecuada para la gestión sectorial que la taxonomía externa de cinco estados del protocolo PCM/SGSD/SSGC (Por iniciar, En proceso, Cumplido con evidencia obligatoria, Redefinido y Desestimado), descartándose asimismo la interoperabilidad con SESIGUE por considerarse innecesaria para los fines del sistema.  
- ~~**Validación con Asistentes Técnicos (ATs) y Puntos Focales sobre campos operativos de seguimiento:** Confirmar con los ATs y puntos focales de OAIPCS la operativa del campo 'Nueva actualización' frente a 'Última actualización' en compromisos e hitos, así como la visualización directa de la columna Región en el listado de compromisos.~~ **Decidido:** se elimina "Nueva actualización"; esa mecánica se reemplaza por la **compartición de enlaces**. "Última actualización" es la marca automática de los cambios en los detalles del compromiso o de cualquier operación CRUD (no lectura) de sus hitos. La Región se mantiene visible en el listado de compromisos.  
- ~~**Confirmación del estado 'Cerrado' en reportes ejecutivos frente a los 4 estados operativos de Compromisos:** Validar con OAIPCS si el término 'Cerrado' utilizado en balances de gestión equivale a la suma agregada de compromisos 'Cumplidos \+ Desestimados' en las vistas ejecutivas, manteniendo intacta la máquina interna de 4 estados operativos (Vigente\_Pendiente, Vigente\_Vencido, Cumplido y Desestimado).~~ **Confirmado:** "Cerrado" = Cumplidos + Desestimados; la franja de resumen de Compromisos muestra la métrica "Cerrado" y "Establecidos" desglosa "Vigentes X · Cerrado Y".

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

