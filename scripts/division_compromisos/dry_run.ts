/**
 * dry_run.ts · Herramienta de división/reclasificación de compromisos (READ-ONLY)
 * =============================================================================
 * Analiza las filas reales de core.compromisos y produce, SIN escribir nada:
 *   · clase propuesta + confianza + motivos por fila (heurísticas sobre datos),
 *   · advertencias de pérdida/inconsistencia por fila con los conteos reales
 *     de datos asociados que las disparan (hitos, historial, cortes, propuestas,
 *     formularios, demandas, vínculos, extensiones 115),
 *   · resumen agregado.
 *
 * Diseño completo: docs/06_operacion/HERRAMIENTA_DIVISION_COMPROMISOS.md
 *
 * Uso:
 *   node --experimental-strip-types scripts/division_compromisos/dry_run.ts
 *   node --experimental-strip-types scripts/division_compromisos/dry_run.ts --json ruta.json
 *   node --experimental-strip-types scripts/division_compromisos/dry_run.ts --codigo CS-2017-0001_COMP001
 *
 * Seguridad: solo SELECT. La sesión se envuelve en BEGIN ... ROLLBACK para
 * garantizar un snapshot consistente y CERO escrituras. RLS: se fija
 * app.rol_codigo='administrador' tras conectar (igual que scripts/_tmp/_clase_dist.mjs).
 * Autocontenido: no importa repos de lib/ ni Angular; solo `pg`.
 */
import { Client } from "pg";

process.loadEnvFile(".env");

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */
type Clase = "compromiso" | "accion_sensible" | "multisectorial";
type Confianza = "alta" | "media" | "baja";
type Severidad = "bloqueo" | "advertencia" | "info";

interface Fila {
  id: string;
  codigo: string;
  clase_actual: Clase;
  titulo: string | null;
  accion: string;
  descripcion_actual: string | null;
  estado: string | null;
  es_legado: boolean;
  anulado: boolean;
  priorizado: boolean;
  asumido_ministro: boolean;
  formal_verbal: string | null;
  tipo_compromiso: string | null;
  fuente_tipo: string | null;
  fuente_actualizacion: string | null;
  documento_fuente_id: string | null;
  madurez_probatoria: string | null;
  cadencia_meses: number | null;
  cadencia_dias: number | null;
  mesa_id: string | null;
  caso_id: string | null;
  unidad_siglas: string | null;
  caso_espejo_mesa: string | null;
  hitos: number;
  hitos_historial: number;
  cortes: number;
  cortes_sin_fuente_sustantivos: number;
  propuestas: number;
  conflictos: number;
  vinculos: number;
  demandas: number;
  avance_reportes: number;
  ia_propuestas: number;
  ext115_filas: number;
  ext115_columnas: number;
  formularios_ref: number;
  formularios_clase: number;
}

interface Advertencia {
  codigo: string;
  severidad: Severidad;
  detalle: string;
  datos?: Record<string, unknown>;
}

interface ResultadoFila {
  codigo: string;
  clase_actual: Clase;
  clase_propuesta: Clase;
  confianza: Confianza;
  scores: Record<Clase, number>;
  motivos: string[];
  requiere_conversion: boolean;
  bloqueada: boolean;
  advertencias: Advertencia[];
  conteos: Record<string, number>;
}

/* ------------------------------------------------------------------ */
/* Heurísticas de clasificación (ponderadas, transparentes)            */
/* ------------------------------------------------------------------ */
const norm = (s: string | null | undefined): string =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

// Frases políticas / promesa de Alta Dirección (peso fuerte).
const FRASES_COMPROMISO: [string, number][] = [
  ["participar activamente", 3],
  ["reuniones convocadas", 3],
  ["suscripcion de contrato", 3],
  ["ratificacion", 3],
  ["resolucion directoral", 3],
  ["cuotas del recurso", 3],
  ["compromiso de fortalecer", 3],
  ["pronunciamiento", 3],
  ["consolidacion de aportes", 3],
  ["comentarios a la rm", 3],
  ["socializacion", 2],
  ["lineamientos", 2],
  ["programa compras", 2],
  ["myperu", 2],
  ["aprobacion o desaprobacion", 2],
  ["parque industrial", 1],
];

// Verbos / objetos operativos de destrabe de área (peso medio).
const FRASES_OPERATIVAS: [string, number][] = [
  ["ejecutar la obra", 2],
  ["ejecucion del proyecto", 2],
  ["ejecutar", 1],
  ["construccion", 2],
  ["culminacion", 2],
  ["expediente tecnico", 2],
  ["mejoramiento", 1],
  ["rehabilitacion", 1],
  ["habilitacion", 1],
  ["elaboracion", 1],
  ["gestionar", 2],
  ["desocupar", 2],
  ["reapertura", 2],
  ["fiscalizacion", 2],
  ["operativos", 2],
  ["control de desembarque", 2],
  ["registro obligatorio", 2],
  ["asistencia tecnica", 2],
  ["monitoreo", 1],
  ["ioarr", 2],
  ["emisor submarino", 2],
  ["media tension", 2],
  ["muelle", 1],
  ["desembarcadero", 1],
  ["dpa", 1],
];

// Áreas ejecutoras mencionadas en el texto (dueño operativo ≠ Alta Dirección).
const AREAS_EJECUTORAS = [
  "direpro", "imarpe", "sanipes", "fondes", "fondepes", "dicapi",
  "mtc", "oga", "pndp", "digenipaa", "digemipaa", "produce debe",
];
const PATRON_DELEGACION = /\b(debe|remitira|dara asistencia|realizan acciones|respuesta de)\b/;

// Espacios de diálogo / multisectorial.
const FRASES_MULTISECTORIAL: [string, number][] = [
  ["mesa de trabajo", 2],
  ["mesa de dialogo", 2],
  ["espacio de dialogo", 2],
  ["comision multisectorial", 2],
  ["grupo de trabajo multisectorial", 2],
  ["intergubernamental", 2],
  ["de manera conjunta", 2],
  ["conjunta con", 2],
  ["varias areas", 2],
];

function contarFrases(texto: string, frases: [string, number][]): { peso: number; hits: string[] } {
  let peso = 0;
  const hits: string[] = [];
  for (const [frase, p] of frases) {
    if (texto.includes(frase)) {
      peso += p;
      hits.push(frase);
    }
  }
  return { peso, hits };
}

const ESTADOS_SUSTANTIVOS = new Set(["en_proceso", "incumplido", "cumplido", "desestimado"]);

function tieneFuenteVerificable(f: Fila): boolean {
  return Boolean((f.fuente_actualizacion ?? "").trim() || f.documento_fuente_id);
}

function puntuar(f: Fila): { scores: Record<Clase, number>; motivos: string[] } {
  const texto = norm(`${f.titulo ?? ""} ${f.accion} ${f.descripcion_actual ?? ""}`);
  const motivos: string[] = [];
  const scores: Record<Clase, number> = { compromiso: 0, accion_sensible: 0, multisectorial: 0 };

  // --- compromiso (promesa política, caso, demandas, cadencia mensual) ---
  const pol = contarFrases(texto, FRASES_COMPROMISO);
  scores.compromiso += pol.peso;
  if (pol.hits.length) motivos.push(`texto político/promesa: ${pol.hits.join(", ")} (+${pol.peso} compromiso)`);
  if (f.caso_id) { scores.compromiso += 1; motivos.push("caso_id presente (+1 compromiso)"); }
  if (f.cadencia_meses != null) { scores.compromiso += 1; motivos.push(`cadencia_meses=${f.cadencia_meses} (+1 compromiso)`); }
  if (f.demandas > 0) { scores.compromiso += 2; motivos.push(`${f.demandas} demanda(s) ciudadana(s) (+2 compromiso)`); }
  if (f.priorizado) { scores.compromiso += 1; motivos.push("priorizado (+1 compromiso)"); }
  if (f.asumido_ministro) { scores.compromiso += 2; motivos.push("asumido_ministro (+2 compromiso)"); }
  if (f.formal_verbal === "formal") { scores.compromiso += 1; motivos.push("formal_verbal=formal (+1 compromiso)"); }
  if (tieneFuenteVerificable(f)) { scores.compromiso += 1; motivos.push("fuente verificable (+1 compromiso)"); }

  // --- accion_sensible (destrabe operativo de área, hitos, cadencia diaria) ---
  const ope = contarFrases(texto, FRASES_OPERATIVAS);
  scores.accion_sensible += ope.peso;
  if (ope.hits.length) motivos.push(`texto operativo: ${ope.hits.slice(0, 6).join(", ")} (+${ope.peso} acción sensible)`);
  const areaHit = AREAS_EJECUTORAS.find((a) => texto.includes(a));
  const delega = PATRON_DELEGACION.test(texto);
  if (areaHit || delega) {
    scores.accion_sensible += 2;
    motivos.push(`área ejecutora/delegación${areaHit ? ` (${areaHit})` : ""} (+2 acción sensible)`);
  }
  if (f.hitos > 0) {
    scores.accion_sensible += 2;
    motivos.push(`${f.hitos} hito(s) activo(s) (+2 acción sensible)`);
    if (f.hitos >= 3) { scores.accion_sensible += 1; motivos.push("≥3 hitos: trazabilidad rica (+1 acción sensible)"); }
  }
  if (f.cadencia_dias != null) { scores.accion_sensible += 1; motivos.push(`cadencia_dias=${f.cadencia_dias} (+1 acción sensible)`); }
  if (f.madurez_probatoria) { scores.accion_sensible += 1; motivos.push(`madurez_probatoria=${f.madurez_probatoria} (+1 acción sensible)`); }
  if (f.unidad_siglas && f.unidad_siglas !== "OAIPCS") { scores.accion_sensible += 2; motivos.push(`unidad de área ${f.unidad_siglas} (+2 acción sensible)`); }
  if (!tieneFuenteVerificable(f) && !f.formal_verbal) { scores.accion_sensible += 1; motivos.push("sin documento formal (+1 acción sensible, señal débil compartida)"); }

  // --- multisectorial (origen en espacio de diálogo, multi-área) ---
  const mul = contarFrases(texto, FRASES_MULTISECTORIAL);
  scores.multisectorial += mul.peso;
  if (mul.hits.length) motivos.push(`texto multi-área/diálogo: ${mul.hits.join(", ")} (+${mul.peso} multisectorial)`);
  if (f.mesa_id) { scores.multisectorial += 3; motivos.push("mesa_id presente (+3 multisectorial)"); }
  if (f.caso_espejo_mesa) { scores.multisectorial += 3; motivos.push(`caso espejo de mesa ${f.caso_espejo_mesa} (+3 multisectorial)`); }
  if (f.propuestas > 0 || f.conflictos > 0) { scores.multisectorial += 1; motivos.push("propuestas/conflictos (+1 multisectorial)"); }

  return { scores, motivos };
}

function proponer(f: Fila, scores: Record<Clase, number>): { propuesta: Clase; confianza: Confianza } {
  const orden: Clase[] = ["compromiso", "accion_sensible", "multisectorial"];
  // argmax; empate favorece la clase actual (conservador).
  let propuesta: Clase = f.clase_actual;
  let top = -Infinity;
  for (const c of orden) {
    if (scores[c] > top || (scores[c] === top && c === f.clase_actual)) {
      top = scores[c];
      propuesta = c;
    }
  }
  const segundo = Math.max(...orden.filter((c) => c !== propuesta).map((c) => scores[c]));
  const margen = top - segundo;
  let confianza: Confianza;
  if (margen >= 3 && top >= 5) confianza = "alta";
  else if (margen >= 1 && top >= 3) confianza = "media";
  else confianza = "baja";
  return { propuesta, confianza };
}

/* ------------------------------------------------------------------ */
/* Advertencias de pérdida / inconsistencia por fila                   */
/* ------------------------------------------------------------------ */
function advertir(f: Fila, propuesta: Clase): { advertencias: Advertencia[]; requiere_conversion: boolean; bloqueada: boolean } {
  const adv: Advertencia[] = [];
  let requiere_conversion = false;
  let bloqueada = false;
  const cambia = propuesta !== f.clase_actual;

  // --- Bloqueos estructurales (CHECK constraints reales) ---
  if (propuesta === "accion_sensible" && f.cadencia_dias == null) {
    requiere_conversion = true;
    adv.push({
      codigo: "CHK_CADENCIA_DIAS",
      severidad: "bloqueo",
      detalle: "chk_compromisos_cadencia_por_clase exige cadencia_dias NOT NULL para accion_sensible; hoy es NULL. La aplicación debe fijar cadencia_dias (default 21) o el UPDATE viola el CHECK.",
      datos: { cadencia_dias_actual: f.cadencia_dias, cadencia_meses_actual: f.cadencia_meses, conversion_sugerida: "cadencia_dias=21" },
    });
  }
  if (propuesta === "multisectorial" && !f.mesa_id) {
    bloqueada = true;
    adv.push({
      codigo: "CHK_MESA_REQUERIDA",
      severidad: "bloqueo",
      detalle: "chk_compromisos_mesa_multisectorial exige mesa_id NOT NULL; hoy NULL y sin caso espejo de mesa. Sin asignación manual de mesa_origen el UPDATE viola el CHECK. BLOQUEAR hasta asignar mesa.",
      datos: { mesa_id_actual: f.mesa_id, caso_espejo_mesa: f.caso_espejo_mesa },
    });
  }
  if (propuesta === "compromiso" && !f.caso_id) {
    bloqueada = true;
    adv.push({ codigo: "CHK_CASO_REQUERIDO", severidad: "bloqueo", detalle: "chk_compromisos_caso_por_clase exige caso_id NOT NULL para compromiso; hoy NULL.", datos: {} });
  }
  if ((propuesta === "compromiso" || propuesta === "multisectorial") && f.cadencia_meses == null) {
    requiere_conversion = true;
    adv.push({ codigo: "CHK_CADENCIA_MESES", severidad: "bloqueo", detalle: "chk_compromisos_cadencia_por_clase exige cadencia_meses NOT NULL para compromiso/multisectorial; hoy NULL. Fijar cadencia_meses (default 1).", datos: { conversion_sugerida: "cadencia_meses=1" } });
  }

  // --- Política de fuente (latente mientras es_legado=true) ---
  const sustantivo = f.estado != null && ESTADOS_SUSTANTIVOS.has(f.estado);
  if ((propuesta === "compromiso" || propuesta === "multisectorial") && sustantivo && !tieneFuenteVerificable(f)) {
    adv.push({
      codigo: "FUENTE_SUSTANTIVA_LATENTE",
      severidad: f.es_legado ? "advertencia" : "bloqueo",
      detalle: f.es_legado
        ? `Estado sustantivo «${f.estado}» sin fuente verificable. Hoy exento por es_legado=true; al perder es_legado en la primera actualización efectiva, la política de la clase exigirá fuente (422 FUENTE_REQUERIDA).`
        : `Estado sustantivo «${f.estado}» sin fuente verificable y es_legado=false: viola la política de fuente de la clase.`,
      datos: { estado: f.estado, es_legado: f.es_legado, fuente_tipo: f.fuente_tipo },
    });
  }
  if (propuesta === "accion_sensible" && f.madurez_probatoria === "con_evidencia" && !tieneFuenteVerificable(f)) {
    adv.push({ codigo: "FUENTE_CON_EVIDENCIA", severidad: "bloqueo", detalle: "madurez_probatoria=con_evidencia exige fuente verificable; hoy no hay.", datos: {} });
  }

  // --- Hitos y trazabilidad ---
  if (cambia && propuesta !== "accion_sensible" && f.hitos > 0) {
    adv.push({
      codigo: "HITOS_FUERA_DE_FOCO",
      severidad: "advertencia",
      detalle: `${f.hitos} hito(s) activo(s) y ${f.hitos_historial} fila(s) de historial. No se borran (FK intacta), pero la UI de «${propuesta}» no centra hitos: la trazabilidad operativa pierde visibilidad.`,
      datos: { hitos: f.hitos, hitos_historial: f.hitos_historial },
    });
  }
  if (propuesta === "accion_sensible" && f.hitos === 0) {
    adv.push({
      codigo: "ACCION_SIN_HITOS",
      severidad: "advertencia",
      detalle: "La acción sensible tiene como núcleo la gestión de hitos con trazabilidad; hoy 0 hitos. La vista quedaría vacía de su razón de ser.",
      datos: { hitos: 0 },
    });
  }

  // --- Cortes / actualizaciones con fuente que viola la nueva política ---
  if (f.cortes_sin_fuente_sustantivos > 0 && (propuesta === "compromiso" || propuesta === "multisectorial")) {
    adv.push({
      codigo: "CORTES_FUENTE_INVALIDA",
      severidad: "advertencia",
      detalle: `${f.cortes_sin_fuente_sustantivos} corte(s) inmutable(s) con estado sustantivo y sin fuente quedarían inconsistentes con la política de fuente de «${propuesta}». Los cortes son inmutables: advertir, no reescribir.`,
      datos: { cortes: f.cortes, cortes_sin_fuente_sustantivos: f.cortes_sin_fuente_sustantivos },
    });
  }

  // --- Propuestas / conflictos (flujo multisectorial) ---
  if (cambia && propuesta !== "multisectorial" && (f.propuestas > 0 || f.conflictos > 0)) {
    adv.push({
      codigo: "PROPUESTAS_HUERFANAS",
      severidad: "advertencia",
      detalle: `${f.propuestas} propuesta(s) y ${f.conflictos} conflicto(s) son flujo multisectorial (enlace externo, diff, consolidación OAIPCS). Al salir de multisectorial quedan huérfanos de su espacio de diálogo.`,
      datos: { propuestas: f.propuestas, conflictos: f.conflictos },
    });
  }

  // --- Formularios / enlaces externos ---
  if (cambia && f.formularios_ref > 0) {
    adv.push({
      codigo: "FORMULARIO_REF_DESALINEADA",
      severidad: "advertencia",
      detalle: `${f.formularios_ref} formulario(s) referencian explícitamente este registro (filtros.compromiso/compromisos) con clase=compromiso. Al cambiar de clase, el enlace apunta a un registro de otra clase: desalineación de clase en el formulario público.`,
      datos: { formularios_ref: f.formularios_ref },
    });
  }
  if (cambia && f.formularios_clase > 0) {
    adv.push({
      codigo: "FORMULARIO_CLASE_EXCLUYE",
      severidad: "info",
      detalle: `${f.formularios_clase} formulario(s) activo(s) de clase=compromiso filtran por clase/unidad/estado (sin pinchar este id). Al cambiar de clase, este registro dejaría de ser incluido por esos enlaces.`,
      datos: { formularios_clase: f.formularios_clase },
    });
  }

  // --- Demandas (origen ciudadano = semántica de compromiso) ---
  if (propuesta === "accion_sensible" && f.demandas > 0) {
    adv.push({
      codigo: "DEMANDAS_EN_ACCION",
      severidad: "advertencia",
      detalle: `${f.demandas} demanda(s) vinculadas (origen ciudadano) son semántica de compromiso político. Una acción sensible operativa no debería arrastrar demandas como origen; revisar el vínculo antes de reclasificar.`,
      datos: { demandas: f.demandas },
    });
  }

  // --- Vínculos suaves ---
  if (cambia && f.vinculos > 0) {
    adv.push({
      codigo: "VINCULOS_CRUZADOS",
      severidad: "info",
      detalle: `${f.vinculos} vínculo(s) suave(s) (deriva_de/vinculado_a). La reclasificación no los borra, pero el otro extremo puede quedar con una semántica de clase distinta; revisar coherencia.`,
      datos: { vinculos: f.vinculos },
    });
  }

  // --- Extensiones 115 ---
  if (cambia && (f.ext115_filas > 0 || f.ext115_columnas > 0)) {
    adv.push({
      codigo: "EXTENSIONES_115",
      severidad: "advertencia",
      detalle: `${f.ext115_filas} fila(s) en tablas de extensión 115 y ${f.ext115_columnas} columna(s) de extensión con valor. Escalamientos/sesiones/sensemaking/devoluciones/percepciones tienen semántica por clase; no se borran (FK), pero pueden quedar huérfanas de significado. Respaldar antes.`,
      datos: { ext115_filas: f.ext115_filas, ext115_columnas: f.ext115_columnas },
    });
  }

  // --- Papelera ---
  if (f.anulado) {
    adv.push({
      codigo: "FILA_ANULADA",
      severidad: "info",
      detalle: "Fila en papelera (anulado_en no nulo). Reclasificar no la restaura; confirmar explícitamente si se incluye en el lote.",
      datos: {},
    });
  }

  return { advertencias: adv, requiere_conversion, bloqueada };
}

/* ------------------------------------------------------------------ */
/* Carga de datos reales (READ-ONLY)                                   */
/* ------------------------------------------------------------------ */
async function cargarFilas(c: Client): Promise<Fila[]> {
  const q = `
    select cmp.id,
           cmp.codigo_compromiso as codigo,
           cmp.clase as clase_actual,
           cmp.titulo,
           cmp.accion_compromiso as accion,
           cmp.descripcion_actual,
           es.codigo as estado,
           cmp.es_legado,
           (cmp.anulado_en is not null) as anulado,
           cmp.priorizado,
           cmp.asumido_ministro,
           cmp.formal_verbal,
           cmp.tipo_compromiso,
           cmp.fuente_tipo,
           cmp.fuente_actualizacion,
           cmp.documento_fuente_id,
           cmp.madurez_probatoria,
           cmp.cadencia_meses,
           cmp.cadencia_dias,
           cmp.mesa_id,
           cmp.caso_id,
           uo.siglas as unidad_siglas,
           m.codigo as caso_espejo_mesa,
           (select count(*) from core.hitos_compromiso h
             where h.compromiso_id=cmp.id and h.anulado_en is null) as hitos,
           (select count(*) from core.hitos_compromiso_estado_historico hist
              join core.hitos_compromiso h on h.id=hist.hito_id
             where h.compromiso_id=cmp.id) as hitos_historial,
           (select count(*) from core.compromiso_actualizaciones a
             where a.compromiso_id=cmp.id) as cortes,
           (select count(*) from core.compromiso_actualizaciones a
             where a.compromiso_id=cmp.id
               and a.estado_seguimiento_id in (2,3,4,5)
               and nullif(trim(coalesce(a.fuente_actualizacion,'')),'') is null
               and a.documento_fuente_id is null) as cortes_sin_fuente_sustantivos,
           (select count(*) from core.compromiso_propuestas p
             where p.compromiso_id=cmp.id) as propuestas,
           (select count(*) from core.compromiso_conflictos cf
             where cf.compromiso_id=cmp.id) as conflictos,
           (select count(*) from core.compromiso_vinculos v
             where (v.origen_id=cmp.id or v.destino_id=cmp.id) and v.anulado_en is null) as vinculos,
           (select count(*) from core.compromiso_demandas cd
             where cd.compromiso_id=cmp.id) as demandas,
           (select count(*) from core.compromiso_avance_reportes ar
             where ar.compromiso_id=cmp.id) as avance_reportes,
           (select count(*) from core.compromiso_ia_propuestas ip
             where ip.compromiso_id=cmp.id) as ia_propuestas,
           (select count(*) from core.compromiso_escalamientos e where e.compromiso_id=cmp.id)
         + (select count(*) from core.compromiso_sesiones_mediacion s where s.compromiso_id=cmp.id)
         + (select count(*) from core.compromiso_devoluciones d where d.compromiso_id=cmp.id)
         + (select count(*) from core.compromiso_sensemaking sm where sm.compromiso_id=cmp.id)
         + (select count(*) from core.compromiso_percepciones pe where pe.compromiso_id=cmp.id)
         + (select count(*) from core.compromiso_actor_vinculo av where av.compromiso_id=cmp.id) as ext115_filas,
           (case when cmp.respaldo_directivo is distinct from 'ninguno' then 1 else 0 end)
         + (case when cmp.requerimiento_oficio is not null then 1 else 0 end)
         + (case when cmp.requerimiento_fecha is not null then 1 else 0 end)
         + (case when cmp.requerimiento_destinatario is not null then 1 else 0 end)
         + (case when cmp.causa_raiz is not null then 1 else 0 end)
         + (case when cmp.medida_preventiva is not null then 1 else 0 end)
         + (case when cmp.riesgo_recurrencia is not null then 1 else 0 end)
         + (case when cmp.proxima_revision_recurrencia is not null then 1 else 0 end)
         + (case when cmp.resultados_intangibles is not null then 1 else 0 end)
         + (case when cmp.evidencia_recepcion_social is not null then 1 else 0 end)
         + (case when cmp.expectativa_confianza is not null then 1 else 0 end)
         + (case when cmp.percepcion_actores is not null then 1 else 0 end)
         + (case when cmp.percepcion_actores_nota is not null then 1 else 0 end)
         + (case when cmp.legitimidad_territorial is not null then 1 else 0 end) as ext115_columnas
      from core.compromisos cmp
      left join core.cat_estados_seguimiento es on es.id=cmp.estado_seguimiento_id
      left join core.cat_unidades_organicas uo on uo.id=cmp.unidad_responsable_id
      left join core.mesas_dialogo m on m.caso_id=cmp.caso_id
     order by cmp.codigo_compromiso`;
  const r = await c.query(q);
  return r.rows.map((row: Record<string, unknown>) => ({
    ...row,
    hitos: Number(row.hitos),
    hitos_historial: Number(row.hitos_historial),
    cortes: Number(row.cortes),
    cortes_sin_fuente_sustantivos: Number(row.cortes_sin_fuente_sustantivos),
    propuestas: Number(row.propuestas),
    conflictos: Number(row.conflictos),
    vinculos: Number(row.vinculos),
    demandas: Number(row.demandas),
    avance_reportes: Number(row.avance_reportes),
    ia_propuestas: Number(row.ia_propuestas),
    ext115_filas: Number(row.ext115_filas),
    ext115_columnas: Number(row.ext115_columnas),
    formularios_ref: 0,
    formularios_clase: 0,
  })) as Fila[];
}

interface Formulario { id: string; clase: string; activo: boolean; filtros: Record<string, unknown> | null; }

async function cargarFormularios(c: Client): Promise<Formulario[]> {
  const r = await c.query(`select id, clase, activo, filtros from core.compromiso_formularios`);
  return r.rows as Formulario[];
}

function idsReferenciados(filtros: Record<string, unknown> | null): string[] {
  if (!filtros) return [];
  const ids: string[] = [];
  if (typeof filtros.compromiso === "string") ids.push(filtros.compromiso);
  if (Array.isArray(filtros.compromisos)) for (const x of filtros.compromisos) if (typeof x === "string") ids.push(x);
  return ids;
}

function enlazarFormularios(filas: Fila[], formularios: Formulario[]): void {
  // formularios que filtran por clase/unidad/estado (no pinchan un id concreto)
  const porClase = new Map<string, number>();
  for (const fo of formularios) {
    if (!fo.activo) continue;
    const refs = idsReferenciados(fo.filtros);
    if (refs.length === 0) porClase.set(fo.clase, (porClase.get(fo.clase) ?? 0) + 1);
  }
  for (const f of filas) {
    let ref = 0;
    for (const fo of formularios) {
      if (!fo.activo) continue;
      if (idsReferenciados(fo.filtros).includes(f.id)) ref++;
    }
    f.formularios_ref = ref;
    // formularios de la clase actual que dejarían de incluir la fila al cambiar de clase
    f.formularios_clase = f.clase_actual === "compromiso" ? (porClase.get("compromiso") ?? 0) : 0;
  }
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const jsonIdx = args.indexOf("--json");
  const jsonPath = jsonIdx >= 0 ? args[jsonIdx + 1] : "scripts/division_compromisos/reporte_dry_run.json";
  const codIdx = args.indexOf("--codigo");
  const filtroCodigo = codIdx >= 0 ? args[codIdx + 1] : null;

  const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
  await c.connect();
  // Snapshot consistente y CERO escrituras: todo termina en ROLLBACK.
  await c.query("begin");
  await c.query(`select set_config('app.rol_codigo','administrador',false)`);

  // Verificación de los valores exactos del check constraint de clase.
  const chk = await c.query(`
    select pg_get_constraintdef(oid) as def from pg_constraint
     where conrelid='core.compromisos'::regclass and conname='chk_compromisos_clase'`);
  const chkDef = chk.rows[0]?.def ?? "(no encontrado)";

  const filas = await cargarFilas(c);
  const formularios = await cargarFormularios(c);
  enlazarFormularios(filas, formularios);

  const resultados: ResultadoFila[] = [];
  for (const f of filas) {
    if (filtroCodigo && f.codigo !== filtroCodigo) continue;
    const { scores, motivos } = puntuar(f);
    const { propuesta, confianza } = proponer(f, scores);
    const { advertencias, requiere_conversion, bloqueada } = advertir(f, propuesta);
    resultados.push({
      codigo: f.codigo,
      clase_actual: f.clase_actual,
      clase_propuesta: propuesta,
      confianza,
      scores,
      motivos,
      requiere_conversion,
      bloqueada,
      advertencias,
      conteos: {
        hitos: f.hitos, hitos_historial: f.hitos_historial, cortes: f.cortes,
        propuestas: f.propuestas, conflictos: f.conflictos, vinculos: f.vinculos,
        demandas: f.demandas, formularios_ref: f.formularios_ref,
        formularios_clase: f.formularios_clase, ext115_filas: f.ext115_filas,
        ext115_columnas: f.ext115_columnas, avance_reportes: f.avance_reportes,
        ia_propuestas: f.ia_propuestas,
      },
    });
  }

  // --- Agregados ---
  const porClase: Record<string, number> = { compromiso: 0, accion_sensible: 0, multisectorial: 0 };
  const porConfianza: Record<string, number> = { alta: 0, media: 0, baja: 0 };
  const porAdvertencia: Record<string, number> = {};
  let conAdvertencias = 0, bloqueadas = 0, requierenConversion = 0, cambian = 0;
  for (const r of resultados) {
    porClase[r.clase_propuesta]++;
    porConfianza[r.confianza]++;
    if (r.clase_propuesta !== r.clase_actual) cambian++;
    if (r.bloqueada) bloqueadas++;
    if (r.requiere_conversion) requierenConversion++;
    if (r.advertencias.length) conAdvertencias++;
    for (const a of r.advertencias) porAdvertencia[a.codigo] = (porAdvertencia[a.codigo] ?? 0) + 1;
  }

  const reporte = {
    generado_en: new Date().toISOString(),
    modo: "READ-ONLY (BEGIN ... ROLLBACK)",
    check_constraint_clase: chkDef,
    total_filas: filas.length,
    filas_analizadas: resultados.length,
    resumen: {
      por_clase_propuesta: porClase,
      por_confianza: porConfianza,
      cambian_de_clase: cambian,
      con_advertencias: conAdvertencias,
      bloqueadas: bloqueadas,
      requieren_conversion: requierenConversion,
      por_tipo_advertencia: porAdvertencia,
    },
    filas: resultados,
  };

  await c.query("rollback");
  await c.end();

  // --- Salida humana ---
  console.log("=== DRY-RUN READ-ONLY · División/reclasificación de compromisos ===");
  console.log(`CHECK clase: ${chkDef}`);
  console.log(`Filas en core.compromisos: ${filas.length} | analizadas: ${resultados.length}`);
  console.log("");
  console.log("--- Resumen agregado ---");
  console.log(`Clase propuesta: ${JSON.stringify(porClase)}`);
  console.log(`Confianza:       ${JSON.stringify(porConfianza)}`);
  console.log(`Cambian de clase: ${cambian} | con advertencias: ${conAdvertencias} | bloqueadas: ${bloqueadas} | requieren conversión: ${requierenConversion}`);
  console.log(`Advertencias por tipo: ${JSON.stringify(porAdvertencia, null, 0)}`);
  console.log("");
  console.log("--- Por fila (clase actual → propuesta [confianza] scores; advertencias) ---");
  for (const r of resultados) {
    const s = `C=${r.scores.compromiso} A=${r.scores.accion_sensible} M=${r.scores.multisectorial}`;
    const flags = [r.bloqueada ? "BLOQUEADA" : null, r.requiere_conversion ? "CONVERSIÓN" : null].filter(Boolean).join(" ");
    console.log(`${r.codigo}  ${r.clase_actual} → ${r.clase_propuesta} [${r.confianza}] (${s}) ${flags}`);
    for (const a of r.advertencias) console.log(`    [${a.severidad}] ${a.codigo}: ${a.detalle}`);
  }

  // --- JSON ---
  const { writeFileSync } = await import("node:fs");
  writeFileSync(jsonPath, JSON.stringify(reporte, null, 2));
  console.log("");
  console.log(`Reporte JSON escrito en: ${jsonPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});