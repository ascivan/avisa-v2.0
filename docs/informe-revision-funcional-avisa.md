# INFORME DE REVISIÓN FUNCIONAL: MÓDULOS DE ACTORES, ALERTAS TEMPRANAS, CASOS Y COMPROMISOS (AVISA – AACC)

**Fecha:** 21 de diciembre de 2026
**Documento de referencia:** Documento de Análisis V1.2 – AVISA AACC (OGTI, 02/12/2026)
**Alcance revisado (app en vivo):**
- `https://diavisa.produce.gob.pe/alertas`
- `https://diavisa.produce.gob.pe/casos`
- `https://diavisa.produce.gob.pe/actores`
- `https://diavisa.produce.gob.pe/compromisos`

**Nota metodológica:** los endpoints de datos (`/api/v1/...`) redirigen a SSO (`302`), por lo que las vistas y modales se exploraron con datos simulados en el cliente. Se verificaron etiquetas, campos, opciones, columnas, botones y transiciones. **No** se pudieron verificar: (a) las columnas exactas de los archivos PDF/Excel exportados, ni (b) el cuerpo exacto del mensaje de WhatsApp (los genera el backend).

**Leyenda de tipo:** `[Diferencia]` la app difiere del documento · `[Faltante]` el documento lo pide y la app no lo tiene · `[Extra]` la app lo tiene y el documento no lo menciona · `[Cumple]` coincide.

---

## Resumen ejecutivo

| Módulo | Diferencias | Faltantes | Extras | Cumple |
|---|---:|---:|---:|---:|
| Transversal (UX) | 6 | 2 | 4 | — |
| Actores (RF-01) | 8 | 3 | 5 | 6 |
| Alertas (RF-02) | 7 | 4 | 6 | 8 |
| **Casos (RF-03)** | **14** | **4** | **6** | **10** |
| **Compromisos (RF-05)** | **5** | **2** | **7** | **8** |

---

# 1. Mecánica transversal de la interfaz

## 1.1. [UX-01] Acciones de fila como menú "Acciones" en lugar de iconos inline
**Tipo:** `[Diferencia]`
El documento describe iconos por fila: Consultar (ojo), Editar (lápiz) y Anular (papelera). En la app, los cuatro módulos usan un único botón **"Acciones"** (menú kebab) que abre un desplegable con **"Ver detalle"**, **"Editar"**, **"Anular"** y las transiciones disponibles según estado/rol. No hay iconos de ojo/lápiz/papelera en la fila.
**Referencia V1.2:** pág. 7 (Actores: "Sub menú de acciones: para Consultar (ojo), Editar (lápiz) y Anular (papelera)"), pág. 16 (Alertas: "columna menú de acciones"), pág. 28 (Casos: acciones masivas), pág. 41 (Compromisos: columna de acciones).

![](image.png)
![](image_1.png)
![](image_8.png)

## 1.2. [UX-02] "Base completa" restringida por rol
**Tipo:** `[Diferencia]`
El documento indica que el desplegable Exportar ofrece "Esta selección" y "Base completa" en los cuatro módulos, sin condicionar por rol. En la app, **"Base completa" solo aparece para Director/Administrador**; con rol Sectorista solo se muestra "Esta selección".
**Referencia V1.2:** pág. 13 (Actores), pág. 27 (Alertas), pág. 39 (Casos), pág. 44 (Compromisos).

![](image_9.png)

## 1.3. [UX-04] Paginación no documentada
**Tipo:** `[Diferencia]`
Todos los listados tienen paginación: Alertas/Actores/Compromisos **25 por página**; Casos **24 por página** (con selector 25/50/100). Esto es diferente al documento pero positivo. Además, la selección de items, de "seleccionar todos" debería poder seleccionar todos los items de toda la base de datos, no solamente los visibles.
**Referencia V1.2:** No especificado en el documento.

![](image_10.png)

## 1.4. [UX-05] Vista extra `/tipos-caso`
**Tipo:** `[Extra]`
Existe la ruta `/tipos-caso` ("Tipos de Caso") con formulario "Registrar tipo de caso" (Nombre, Guardar/Cancelar), botón "Listado/Actualizar" y columnas IDENTIFICADOR / NOMBRE / ACCIONES. No está descrita en el documento.
**Referencia V1.2:** no figura en el documento.

![](image_11.png)

## 1.5. [UX-06] Botones "Nuevo" con prefijo "+"
**Tipo:** `[Diferencia]`
El documento usa "Nuevo"; la app usa **"+ Nueva alerta"**, **"+ Nuevo caso"**, **"+ Nuevo actor"**, **"+ Nuevo compromiso"**. Homogeneizar a "Nuevo
**Referencia V1.2:** págs. 7, 16, 28, 41.

![](image_12.png)

## 1.6. [UX-07] Cierre de modales/paneles con Esc o clic fuera
**Tipo:** `[Cumple parcial]`
Se observó que los modales/paneles se cierran con **Esc** y con el botón de cierre. El documento no especifica el mecanismo de cierre. Se recomienda homologar también el cierre con clic fuera y el aviso de cambios sin guardar.
**Referencia V1.2:** págs. 9, 17, 21 (paneles de registro/edición). No especificado.

![](image_13.png)

## 1.7. [UX-08] Aviso de cambios sin guardar
**Tipo:** `[Faltante]`
No se observó confirmación al cerrar un formulario con cambios sin guardar. El documento no lo exige, pero se recomienda para evitar pérdida de redacciones largas (especialmente en Alertas y Casos).
**Referencia V1.2:** págs. 9, 17, 21, 29, 33, 42 (paneles de registro/edición). No especificado.

> 📸 **Captura pendiente:** `capturas/ux-08-cambios-sin-guardar.png` — Intento de cierre con cambios sin guardar.

## 1.8. [UX-09] Auditoría no visible en paneles de registro/edición
**Tipo:** `[Diferencia]`
El documento indica que todo registro/actualización almacena usuario y fecha/hora de creación y última modificación. En la app, los paneles de registro/edición **no muestran** esos campos; solo algunos detalles muestran "Registro jperez" (Casos) o "Registro" (Compromisos), y Alertas no muestra "Modificó/Último revisor" en el detalle.
**Referencia V1.2:** pág. 11 (Actores), pág. 19 y 22 (Alertas), pág. 32 (Casos), pág. 44 (Compromisos).

![](image_14.png)

## 1.9. [UX-10] Transiciones extra no documentadas
**Tipo:** `[Extra]`
La app incorpora transiciones no descritas en el documento:
- **Alertas:** Archivar sin caso, Desarchivar, Restaurar, Reenviar a revisión.
- **Casos:** Reabrir caso, Restaurar caso.
- **Compromisos:** Iniciar, Marcar como cumplido, Redefinir, Desestimar, Reabrir, Anular, Restaurar.
**Referencia V1.2:** no figuran en el documento (solo se describen Aprobar/Solicitar modificación en Alertas, Archivar/Anular en Casos, y Registrar/Editar en Compromisos).

# 4. Revisión del módulo de Casos y Expediente Integral (RF-03)

> **Revisión visual (capturas anotadas):**
> - ![Expediente](capturas/casos-revision-03-expediente.png) — Expediente: cabecera, orden de secciones y panel de relaciones.
> - ![Mapeo de actores y Línea de tiempo](capturas/casos-revision-04-mapeo-actores-linea-tiempo.png) — Mapeo de actores y Línea de tiempo.
> - ![Demandas y Acuerdos](capturas/casos-revision-05-demandas-acuerdos.png) — Demandas y Acuerdos y compromisos.

## 4.1. Listado de Casos

### 4.1.1. [CAS-01] "Ver detalle" redundante en tarjetas
**Tipo:** `[Diferencia]`
En las tarjetas, **"Ver detalle"** es redundante con **"Abrir detalle"** y con el clic en la tarjeta.
**Referencia V1.2:** pág. 28 (Listado de Casos).

> 📸 **Captura pendiente:** `capturas/cas-01-tarjetas.png` — Vista Tarjetas del listado de Casos.

### 4.1.2. [CAS-02] Exportar base completa faltante en el listado
**Tipo:** `[Faltante]`
En el listado falta la opción **"Exportar base completa"**.
**Referencia V1.2:** pág. 39–40 (Exportar y Estructura del reporte impreso).

> 📸 **Captura pendiente:** `capturas/cas-02-exportar.png` — Menú Exportar del listado de Casos.

### 4.1.3. [CAS-03] Priorizado automático según el riesgo
**Tipo:** `[Diferencia]`
El documento incluye la **marca de Priorizado (Sí/No)** dentro de los datos generales del expediente. La app **no** la incluye en el panel "Editar caso"; está en el panel lateral **"Priorizado"** con botón **"Sí"**. Deberían marcarse como priorizados automáticamente según el riesgo (en el UI, al inicio de todas las listas de casos).
**Referencia V1.2:** pág. 34 (Datos generales del expediente).

## 4.2. Registro de caso

### 4.2.1. [CAS-04] Etiquetas de riesgo y resumen
**Tipo:** `[Diferencia]`
El documento: "Riesgo actual (Descripción de texto libre y Nivel)" y "Resumen ejecutivo". La app usa **"Nivel de riesgo"** y **"Descripción del riesgo"** dentro de "RIESGO ACTUAL Y RESUMEN", y **"Resumen ejecutivo"**.
**Referencia V1.2:** pág. 31 (Riesgo actual) y pág. 32 (Resumen ejecutivo).

> 📸 **Captura pendiente:** `capturas/cas-04-registro-riesgo.png` — Sección "Riesgo actual y resumen" del registro de caso.

## 4.3. Editar caso

### 4.3.1. [CAS-05] Edición incompleta y ventana innecesaria
**Tipo:** `[Diferencia]`
"Editar caso" no permite editar varias cosas importantes (no figuran, por ejemplo, los documentos) y abre una ventana innecesaria. Además, no hay botón de exportar en la vista de detalle.
**Referencia V1.2:** pág. 33–34 (Editar los casos).

> 📸 **Captura pendiente:** `capturas/cas-05-editar.png` — Panel "Editar caso".

### 4.3.2. [CAS-06] Ámbito no editable
**Tipo:** `[Diferencia]`
La app muestra **"ÁMBITO: Sin región"** con el aviso **"El ámbito (Nacional, regiones, distrito y lugar) se fija en el registro y no se puede modificar."** Eso debe cambiar.
**Referencia V1.2:** pág. 34 (Datos generales del expediente).

> 📸 **Captura pendiente:** `capturas/cas-06-editar-ambito.png` — Sección "Ámbito" en edición.

## 4.4. Expediente (detalle del caso)

### 4.4.1. [CAS-07] Cabecera: faltan botones y color de riesgo
**Tipo:** `[Faltante]` / `[Diferencia]`
- **Faltan botones en la cabecera:** **Archivar caso**, **Anular caso** (solo Director, tonalidad roja) y **Exportar**. Hoy solo se muestran **Editar** e **Imprimir** (anotación 2).
- **Color de riesgo:** "Riesgo bajo" debe ser **azul**, no verde (anotación 1).
**Referencia V1.2:** pág. 33–34 y pág. 37 (Imprimir caso).

### 4.4.2. [CAS-08] Orden y contenido de las secciones
**Tipo:** `[Diferencia]` / `[Faltante]`
- **Orden:** "Resumen ejecutivo" y "Riesgo actual" deben ir **primero**, luego la sección "Datos generales" (anotaciones 5 y 6).
- **Campos que no van:** en "Datos generales" deben retirarse **Unidad responsable**, **Sectorista** y **Registro** (anotación 3).
- **Etiqueta "Nivel de conflictividad":** el texto se parte ("Nivel de c…") y desalinea el valor; debe mostrarse completo en una línea (anotación 4).
**Referencia V1.2:** pág. 34–35.

### 4.4.3. [CAS-09] Panel "Relaciones del caso"
**Tipo:** `[Diferencia]` / `[Extra]`
- **Quitar "Datos generales"** del panel lateral (anotación 7).
- **Icono incorrecto** en "Línea de tiempo" (anotación 8).
- **"Historial" sin número** (anotación 9).
- El panel conserva: Mapeo de actores, Línea de tiempo, Demandas, Acuerdos y compromisos, Alertas vinculadas, Documentos, Historial, Priorizado y Análisis de caso (CANVA).
**Referencia V1.2:** pág. 34–35 (Panel lateral de Relaciones y Análisis de Caso).

### 4.4.4. [CAS-10] Mapeo de actores
**Tipo:** `[Diferencia]` / `[Faltante]`
- **Falta la opción "Desconocido"** en el desplegable de **Posicionamiento** (hoy: Dialogante, Legitimante, Conflictivo) (anotación 10).
- Se mantiene: documento "Tipologías" vs app "Posicionamiento"; columnas extra "Desde"; controles "Ver desvinculados" y "Posicionamiento (opcional)".
**Referencia V1.2:** pág. 35 (Actores).

### 4.4.5. [CAS-11] Línea de tiempo (Registro de hechos)
**Tipo:** `[Diferencia]` / `[Faltante]`
- **Mover botones arriba a la derecha:** "Registrar hecho" y "Copiar" deben ir en la parte superior derecha de la sección (hoy "+ Registrar hecho" está a la izquierda) (anotación 11).
- **Falta botón "Copiar"** en la sección (anotación 12).
- **Quitar la información de registro** de cada hito (p. ej. "oaipcs_temp25 · 21/12/2026 11:50") (anotación 14).
- **Icono incorrecto** en el encabezado de "Línea de tiempo" (anotación 15).
- Se mantiene: documento "Registro de hechos" vs app "Línea de tiempo"; menú "Acciones" con "Editar hecho / Anular hecho"; panel "Registrar hecho" coincide.
**Referencia V1.2:** pág. 35 (Registro de hechos).

### 4.4.6. [CAS-12] Demandas
**Tipo:** `[Diferencia]` / `[Faltante]`
- **Mover botones arriba a la derecha:** "Registrar demanda" y "Copiar" deben ir en la parte superior derecha de la sección (anotación 16).
- **Falta botón "Copiar"** (anotación 17).
- **Faltan columnas:** **Checkbox**, **Origen** (un documento o alerta temprana) y **Compromisos asociados** (anotación 18).
- **Quitar la información de registro** de cada demanda (anotación 19).
- Se mantiene: "Eliminar demanda" (documento) vs "Anular demanda" (app); menú "Acciones": Editar demanda / Anular demanda / Copiar; panel "Registrar demanda" coincide.
**Referencia V1.2:** pág. 36 (Demandas).

### 4.4.7. [CAS-13] Acuerdos y compromisos
**Tipo:** `[Diferencia]`
- **Columnas incompletas y/o con nombres cambiados** de acuerdo al documento AVISA v1.1 (anotación 18).
- Se mantiene: sección con "+ Registrar compromiso" y columnas Código, Acción comprometida, Plazo, Estado.
**Referencia V1.2:** pág. 36 (Acuerdos y compromisos).

## 4.5. Consultar detalle de casos

### 4.5.1. [CAS-20] Modal de consulta con campos extra
**Tipo:** `[Extra]`
El modal muestra: código, estado, **Priorizado**, título, "Última actualización", Región, Nivel de riesgo, Estado, Nivel de conflictividad, **Inicio**, **Sectorista**, Resumen del caso, "Secciones del expediente" (Línea de tiempo, Acuerdos, Actores, Demandas, **Alertas vinculadas**, Documentos, Caso de análisis CANVA), "Cerrar" y "Abrir expediente completo". El documento no menciona Priorizado, Inicio, Sectorista ni Alertas vinculadas en este modal.
**Referencia V1.2:** pág. 37–38 (Consultar detalle de casos).

> 📸 **Captura pendiente:** `capturas/cas-20-consulta.png` — Modal de consulta rápida del caso.

## 4.6. Eliminar / Anular / Dar de Baja caso

### 4.6.1. [CAS-21] Modal "Anular caso"
**Tipo:** `[Cumple]` (con `[Extra]` de texto)
El modal coincide: "Anular caso", anulación lógica, "MOTIVO DE LA ANULACIÓN 0 / 10 caracteres mínimos", "Anular caso" / "Cancelar". La app agrega: "Sus hechos, demandas, compromisos y alertas vinculadas se anulan con él; al restaurarlo se recuperan." El acceso es por menú "Anular caso" (no papelera).
**Referencia V1.2:** pág. 38 (Eliminar / Anular / Dar de Baja caso).

> 📸 **Captura pendiente:** `capturas/cas-21-anular.png` — Modal "Anular caso".

## 4.7. Archivar caso

### 4.7.1. [CAS-22] Modal "Archivar caso"
**Tipo:** `[Diferencia]`
El documento: "Al pulsar Confirmar, actualiza el estado ha Archivado manteniendo el expediente disponible." La app: modal "Archivar caso" con **"El caso queda en solo lectura: no se podrá editar ni gestionar sus relaciones hasta que se reabra."**, campo **"Motivo 0 / 1000"** (mínimo 10) y botón **"Archivar caso"**. La app **exige motivo** (no documentado) y describe "solo lectura hasta reabrir" (existe transición "Reabrir caso", no documentada).
**Referencia V1.2:** pág. 39 (Archivar caso).

> 📸 **Captura pendiente:** `capturas/cas-22-archivar.png` — Modal "Archivar caso".

## 4.8. Exportar

### 4.8.1. [CAS-23] Menú Exportar
**Tipo:** `[Cumple]` / `[Diferencia]`
El menú coincide (Esta selección / Base completa; JSON/Excel/PDF). **Base completa solo Director/Administrador.** Columnas del reporte impreso (Estado, Prioridad, Nivel de conflictividad, Región, Demandas, Código, Título, Descripción y Descripción riesgo) no verificables desde la UI.
**Referencia V1.2:** pág. 39–40.

> 📸 **Captura pendiente:** `capturas/cas-23-exportar.png` — Menú Exportar de Casos.

---

# 5. Revisión del módulo de Compromisos (RF-05)

## 5.1. Listado de compromisos

Se han agregado nuevos filtros, se reescribieron los titulos de las tablas.

**Tipo:** `[Extra]`
En el código, se muestra: **Ver detalle, Editar, Iniciar, Marcar como cumplido, Redefinir, Desestimar, Reabrir, Anular, Restaurar**. Pero ni Director ni Sectorista pueden Editar
**Referencia V1.2:** pág. 41–42 (Listado y Registrar/Editar compromisos).

![](image_15.png)

## 5.2. Registrar compromiso ("Nuevo compromiso")

**Tipo:** `[Extra]`
"Atiende brecha de género" (checkbox) y "Medios de verificación" (URL, placeholder "https://…") con la nota **"Enlace al acta u otra evidencia. Es obligatorio para marcar el compromiso como cumplido."** El documento solo describe el campo de enlace; no menciona la obligatoriedad para marcar cumplido. Además, brecha de género no es necesario (retirar)
**Referencia V1.2:** pág. 44 (Brecha de género y Medios de verificación).

![](image_16.png)

## 5.4. Ver detalle (modal no documentado)

**Tipo:** `[Extra]`
Positivo, pero modal no descrito en el documento: "Compromiso CS-…", estado, "Por vencer", acción, "Caso: CS-… — …", Fecha de inicio, Fecha de vencimiento, Cumplimiento, Tipo, Clasificación del alcance, Carácter, Nivel de gobierno, Unidad responsable, Alcance geográfico, Punto focal, Brecha de género, Registro.

**Referencia V1.2:** no figura en el documento.
