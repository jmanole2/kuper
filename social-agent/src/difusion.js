// Campañas de WhatsApp con segmentos y aprobación (difusión).
// 1. Segmento: los contactos del embudo que cumplen filtros (etapas, etiquetas, origen, resultado, días sin actividad).
//    Siempre se excluye a quien pidió no recibir mensajes (etiqueta "baja") y a quien ya recibió una campaña
//    en los últimos días (frecuencia), para no saturar ni arriesgar el número.
// 2. Plantilla: cuando el negocio escribe primero, Meta exige una plantilla aprobada. Se leen de la cuenta de
//    WhatsApp del cliente (si se conectó desde el panel) o se escribe el nombre a mano. Las variables {{1}}, {{2}}…
//    se llenan con datos del contacto (nombre, empresa, etapa) o con un texto fijo.
// 3. Aprobación: la campaña se crea como borrador y alguien del equipo la aprueba. Nada sale antes.
// 4. Envío escalonado: unos cuantos por minuto, solo en horario (9 a 20 h) y con tope diario (Meta empieza en 250
//    contactos al día por número). Va directo a la API de WhatsApp con el token del panel o, si no, por el agente.
import { config } from './config.js';
import * as db from './db.js';
import * as embudo from './embudo.js';
import { llamarAgente, agenteConfigurado } from './agente.js';

export const hooks = { fetch: (...a) => fetch(...a), agente: (...a) => llamarAgente(...a), ahora: () => new Date() }; // pruebas

export const ESTADOS = {
  borrador: ['Por aprobar', '#fbbf24'],
  enviando: ['Enviando', '#4ade80'],
  pausada: ['En pausa', '#a39d93'],
  terminada: ['Terminada', '#c9f53a'],
  cancelada: ['Cancelada', '#f87171'],
};
export const FUENTES = { nombre: 'Nombre del contacto', empresa: 'Empresa', etapa: 'Etapa del embudo', texto: 'Texto fijo' };
const POR_VUELTA = 15;          // mensajes por minuto
const HORAS = [9, 20];          // horario de envío (hora del cliente)
export const FRECUENCIA_DIAS = 7;
const BAJA = /^(baja|no contactar|no molestar)$/i;

let tablas = false;
const d = () => { if (!tablas) ensureTables(); return db.getDb(); };
export function ensureTables() {
  tablas = true;
  db.getDb().exec(`CREATE TABLE IF NOT EXISTS difusiones (
    id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL, filtros_json TEXT NOT NULL, plantilla TEXT NOT NULL, idioma TEXT NOT NULL DEFAULT 'es_MX',
    cuerpo TEXT, variables_json TEXT NOT NULL DEFAULT '[]', tope_diario INTEGER NOT NULL DEFAULT 250,
    estado TEXT NOT NULL DEFAULT 'borrador', creada_por TEXT, aprobada_por TEXT, aprobada_at TEXT, error TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS difusion_envios (
    difusion_id INTEGER NOT NULL REFERENCES difusiones(id) ON DELETE CASCADE, lead_id INTEGER NOT NULL,
    telefono TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pendiente', error TEXT, enviado_at TEXT,
    PRIMARY KEY (difusion_id, lead_id));
  CREATE INDEX IF NOT EXISTS difusion_envios_lead ON difusion_envios(lead_id, enviado_at);`);
  const cols = db.getDb().prepare('PRAGMA table_info(difusiones)').all().map((c) => c.name);
  // Automática: cada día agrega a quien vaya entrando al segmento (una vez por persona por campaña).
  if (!cols.includes('recurrente')) db.getDb().exec('ALTER TABLE difusiones ADD COLUMN recurrente INTEGER NOT NULL DEFAULT 0');
  if (!cols.includes('revisada_at')) db.getDb().exec('ALTER TABLE difusiones ADD COLUMN revisada_at TEXT');
  if (!cols.includes('imagen')) db.getDb().exec('ALTER TABLE difusiones ADD COLUMN imagen TEXT'); // link de la imagen del encabezado
}

// ------------------------------------------------------------ segmentos
const dias = (t, ahora) => (t ? (ahora - new Date(String(t).replace(' ', 'T') + (String(t).includes('Z') ? '' : 'Z'))) / 86400000 : Infinity);
export function limpiarFiltros(f = {}) {
  const lista = (x) => (Array.isArray(x) ? x : String(x || '').split(',')).map((s) => String(s).trim()).filter(Boolean).slice(0, 30);
  const num = (x) => (x === '' || x === undefined || x === null || !Number.isFinite(Number(x)) ? null : Math.max(0, Math.round(Number(x))));
  return { embudo: String(f.embudo || '').slice(0, 60), etapas: lista(f.etapas), tags: lista(f.tags).map((t) => t.toLowerCase()), origen: String(f.origen || '').slice(0, 30),
    resultado: String(f.resultado || '').slice(0, 20), sin_actividad: num(f.sin_actividad), max_dias: num(f.max_dias) };
}

/** Contactos con WhatsApp que cumplen los filtros (y no están excluidos). */
export function segmento(client, filtros, { ahora = hooks.ahora() } = {}) {
  const f = limpiarFiltros(filtros);
  const recientes = new Set(d().prepare(`SELECT DISTINCT e.lead_id FROM difusion_envios e JOIN difusiones x ON x.id = e.difusion_id
    WHERE x.client_id = ? AND e.status = 'enviado' AND datetime(e.enviado_at) >= datetime('now', ?)`).all(client.id, `-${FRECUENCIA_DIAS} days`).map((r) => r.lead_id));
  const out = { leads: [], excluidos: { sin_whatsapp: 0, baja: 0, recientes: 0 } };
  for (const l of db.listLeads(client.id, { limit: 100000 })) {
    if (f.embudo && (embudo.embudoDe(client, l)?.id !== f.embudo)) continue;
    if (f.etapas.length && !f.etapas.includes(embudo.etapaDe(client, l)?.id)) continue;
    const tags = embudo.tagsDe(l).map((t) => String(t).toLowerCase());
    if (f.tags.length && !f.tags.some((t) => tags.includes(t))) continue;
    if (f.origen && l.origen !== f.origen) continue;
    if (f.resultado && (l.resultado || 'abierto') !== f.resultado) continue;
    if (f.sin_actividad !== null && dias(l.updated_at, ahora) < f.sin_actividad) continue;
    if (f.max_dias !== null && dias(l.created_at, ahora) > f.max_dias) continue;
    if (!l.telefono || String(l.telefono).replace(/\D/g, '').length < 10) { out.excluidos.sin_whatsapp++; continue; }
    if (tags.some((t) => BAJA.test(t))) { out.excluidos.baja++; continue; }
    if (recientes.has(l.id)) { out.excluidos.recientes++; continue; }
    out.leads.push(l);
  }
  return out;
}

// ------------------------------------------------------------ plantillas
const wa = (client) => db.clientCredentials(client).whatsapp || {};
export const directo = (client) => Boolean(wa(client).token && wa(client).phone_id);
const graph = () => `https://graph.facebook.com/${config.whatsappApp?.graph || 'v23.0'}`;

// La lista de plantillas se guarda unos minutos por marca: Meta limita cuántas veces se consulta la cuenta
// (error 80008, "too many calls to this WhatsApp Business account") y la página de Campañas la pedía cada vez.
// Al crear o borrar una plantilla se olvida la lista; si Meta falla, se usa la última que sí llegó.
export const LISTA_MIN = 10;
const listaPlantillas = new Map();
export const olvidarPlantillas = (client) => listaPlantillas.delete(client.id);
const limite = (e) => [80008, 4, 17, 32, 613, 429].includes(Number(e?.codigo)) || /80008|too many calls|rate limit|request limit/i.test(String(e?.message || ''));
/** Todas las plantillas de la cuenta de WhatsApp del cliente (si se conectó desde el panel), con su estado en Meta. */
export async function todasPlantillas(client, { fresca = false } = {}) {
  const w = wa(client);
  if (!w.token || !w.waba_id) return null;
  const guardada = listaPlantillas.get(client.id);
  const conImagen = (lista) => lista.map((t) => ({ ...t, imagen_guardada: t.encabezado === 'image' ? imagenPlantilla(client, t.nombre) : '' }));
  if (!fresca && guardada && guardada.waba === w.waba_id && Date.now() - guardada.ts < LISTA_MIN * 60000) return conImagen(guardada.lista);
  try {
    const lista = await consultarPlantillas(w);
    listaPlantillas.set(client.id, { ts: Date.now(), waba: w.waba_id, lista });
    return conImagen(lista);
  } catch (e) {
    if (guardada && guardada.waba === w.waba_id) return conImagen(guardada.lista); // Meta no contestó: la última lista buena
    if (limite(e)) throw new Error('Meta pidió esperar unos minutos antes de volver a consultar tus plantillas (límite de consultas, error 80008). Intenta en 5 a 10 minutos.');
    throw e;
  }
}
async function consultarPlantillas(w) {
  const r = await hooks.fetch(`${graph()}/${w.waba_id}/message_templates?fields=name,language,status,category,components,rejected_reason&limit=100`, { headers: { Authorization: `Bearer ${w.token}` }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw Object.assign(new Error(j.error?.message || `Meta respondió ${r.status}`), { codigo: j.error?.code || r.status });
  if (!Array.isArray(j.data)) throw new Error('Meta respondió algo inesperado al pedir las plantillas.');
  return j.data.map((t) => ({ nombre: t.name, idioma: t.language, categoria: t.category, estado: t.status, motivo: t.rejected_reason && t.rejected_reason !== 'NONE' ? t.rejected_reason : '',
    cuerpo: (t.components || []).find((c) => c.type === 'BODY')?.text || '', ...requisitos(t.components) }));
}
/** Qué pide una plantilla además del texto: encabezado (texto con variable o multimedia) y botones con link variable. */
export function requisitos(components = []) {
  const h = components.find((c) => c.type === 'HEADER');
  const body = components.find((c) => c.type === 'BODY');
  const botones = (components.find((c) => c.type === 'BUTTONS')?.buttons || []);
  return {
    vars_cuerpo: cuantasVariables(body?.text || ''),
    encabezado: !h ? '' : h.format === 'TEXT' ? (cuantasVariables(h.text) ? 'texto_variable' : 'texto') : String(h.format || '').toLowerCase(),
    encabezado_texto: h?.format === 'TEXT' ? h.text || '' : '',
    botones_url_variable: botones.filter((b) => b.type === 'URL' && /\{\{\d+\}\}/.test(b.url || '')).length,
    botones: botones.map((b) => b.text).filter(Boolean),
  };
}
const cacheReq = new Map();
/** Revisa (con lo que dice Meta de la plantilla) que la campaña mande todo lo que la plantilla pide. */
async function revisarPlantilla(client, plantilla, idioma, vals, imagen = '') {
  const k = `${client.id}:${plantilla}:${idioma}`;
  let t = cacheReq.get(k);
  if (!t || Date.now() - t.ts > 10 * 60000) {
    try {
      let l = await todasPlantillas(client); if (l === null) return;
      const vista = l.find((x) => x.nombre === plantilla && x.idioma === idioma);
      if (vista?.estado !== 'APPROVED') l = await todasPlantillas(client, { fresca: true }).catch(() => l); // quizá Meta la aprobó hace poco
      t = { ts: Date.now(), p: (l || []).find((x) => x.nombre === plantilla && x.idioma === idioma) || null, existe: (l || []).filter((x) => x.nombre === plantilla).map((x) => x.idioma) }; }
    catch { return; } // sin poder consultar, se intenta igual
    if (t.p?.estado === 'APPROVED') cacheReq.set(k, t); // solo se recuerda lo aprobado: si la acaban de crear, se vuelve a consultar
  }
  if (!t.p) throw new Error(t.existe?.length ? `La plantilla "${plantilla}" no existe en idioma "${idioma}" (sí en: ${t.existe.join(', ')}). Cambia el idioma de la campaña.` : `No encontré la plantilla "${plantilla}" en tu cuenta de WhatsApp.`);
  if (t.p.estado !== 'APPROVED') throw new Error(`La plantilla "${plantilla}" todavía no está aprobada por Meta.`);
  if (t.p.encabezado === 'image' && !imagen) throw new Error(`La plantilla "${plantilla}" lleva imagen en el encabezado: sube la imagen en la campaña.`);
  if (['video', 'document', 'location'].includes(t.p.encabezado)) throw new Error(`La plantilla "${plantilla}" tiene encabezado de ${t.p.encabezado === 'image' ? 'imagen' : t.p.encabezado === 'video' ? 'video' : t.p.encabezado === 'document' ? 'documento' : 'ubicación'} y el panel todavía no lo manda. Usa una plantilla sin encabezado multimedia.`);
  if (t.p.encabezado === 'texto_variable') throw new Error(`La plantilla "${plantilla}" tiene una variable en el encabezado y el panel todavía no la llena. Usa una plantilla con encabezado fijo o sin encabezado.`);
  if (t.p.botones_url_variable) throw new Error(`La plantilla "${plantilla}" tiene un botón con link variable y el panel todavía no lo llena. Usa una plantilla con link fijo.`);
  if (vals.length < t.p.vars_cuerpo) throw new Error(`La plantilla "${plantilla}" pide ${t.p.vars_cuerpo} dato(s) en el texto ({{1}}…{{${t.p.vars_cuerpo}}}) y la campaña llena ${vals.length}. Configúralos en "Con qué se llena cada variable".`);
}
/** Plantillas aprobadas (las que se pueden usar en campañas). */
export async function plantillas(client) {
  const l = await todasPlantillas(client);
  return l === null ? null : l.filter((t) => t.estado === 'APPROVED');
}
/** Plantillas aprobadas que se pueden mandar a mano desde un chat: sin encabezado multimedia ni variables fuera del cuerpo. */
export async function plantillasParaChat(client) {
  const l = await plantillas(client);
  return l === null ? null : l.filter((t) => !['video', 'document', 'location', 'texto_variable'].includes(t.encabezado) && (t.encabezado !== 'image' || imagenPlantilla(client, t.nombre)) && !t.botones_url_variable && t.vars_cuerpo <= 5);
}
export const CATEGORIAS = { MARKETING: 'Marketing (promociones, recompra, novedades)', UTILITY: 'Utilidad (recordatorios, avisos de un trámite o pedido)' };
/** Borra una plantilla (todos sus idiomas) de la cuenta de WhatsApp del cliente. */
export async function borrarPlantilla(client, nombre) {
  const w = wa(client);
  if (!w.token || !w.waba_id) throw new Error('Conecta primero tu WhatsApp para administrar plantillas.');
  const n = String(nombre || '').trim();
  if (!/^[a-z0-9_]{1,512}$/.test(n)) throw new Error('Nombre de plantilla no válido.');
  const r = await hooks.fetch(`${graph()}/${w.waba_id}/message_templates?name=${encodeURIComponent(n)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${w.token}` }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.error_user_msg || j.error?.message || `Meta respondió ${r.status}`);
  olvidarPlantillas(client);
  db.kvSet(`plantilla_img:${client.id}:${n}`, '');
  db.logEvent({ clientId: client.id, tipo: 'plantilla_borrada', detalle: n });
  return true;
}
/** Crea una plantilla en la cuenta de WhatsApp del cliente y la manda a revisión de Meta. */
export async function crearPlantilla(client, { nombre, categoria, idioma = 'es_MX', cuerpo, ejemplos = [], pie = '', imagen = null }) {
  const w = wa(client);
  if (!w.token || !w.waba_id) throw new Error('Para crear plantillas desde aquí, conecta primero tu WhatsApp en "Lo que sabe tu agente".');
  const n = String(nombre || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60);
  if (!n) throw new Error('Ponle nombre a la plantilla (ej. recordatorio_cita).');
  if (!CATEGORIAS[categoria]) throw new Error('Elige la categoría.');
  const texto = String(cuerpo || '').replace(/\r\n/g, '\n').trim();
  if (!texto || texto.length > 1024) throw new Error('Escribe el texto (máximo 1024 caracteres).');
  const nv = cuantasVariables(texto);
  const vals = Array.from({ length: nv }, (_, i) => String(ejemplos[i] || '').trim().slice(0, 60));
  if (vals.some((v) => !v)) throw new Error(`Meta pide un ejemplo para cada variable ({{1}}…{{${nv}}}). Escribe cómo se vería con un cliente real.`);
  if (/^\s*\{\{\d+\}\}|\{\{\d+\}\}\s*$/.test(texto)) throw new Error('Meta no acepta que el texto empiece o termine con una variable. Agrega una palabra antes o después.');
  const components = [{ type: 'BODY', text: texto, ...(nv ? { example: { body_text: [vals] } } : {}) }];
  if (imagen?.ruta) components.unshift({ type: 'HEADER', format: 'IMAGE', example: { header_handle: [await subirEjemplo(w, imagen)] } });
  const p = String(pie || '').trim().slice(0, 60);
  if (p) components.push({ type: 'FOOTER', text: p });
  const r = await hooks.fetch(`${graph()}/${w.waba_id}/message_templates`, { method: 'POST', headers: { Authorization: `Bearer ${w.token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ name: n, language: String(idioma || 'es_MX').slice(0, 10), category: categoria, components }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.error_user_msg || j.error?.message || `Meta respondió ${r.status}`);
  olvidarPlantillas(client);
  if (imagen?.ruta && linkImagen(imagen.url)) guardarImagenPlantilla(client, n, imagen.url);
  db.logEvent({ clientId: client.id, tipo: 'plantilla_creada', detalle: `${n} (${categoria}): ${j.status || 'PENDING'}` });
  return { nombre: n, estado: j.status || 'PENDING', id: j.id };
}
// Imagen del encabezado: la que se subió al crear la plantilla desde el panel queda guardada y la usan las campañas
// (y el envío desde el chat) si no traen otra. Para plantillas creadas fuera del panel, la campaña debe traer la suya.
export const imagenPlantilla = (client, nombre) => db.kvGet(`plantilla_img:${client.id}:${nombre}`) || '';
export const guardarImagenPlantilla = (client, nombre, url) => db.kvSet(`plantilla_img:${client.id}:${nombre}`, url);
export const linkImagen = (x) => { const u = String(x || '').trim(); return /^https:\/\/\S+$/i.test(u) && u.length <= 1000 ? u : ''; };
export const TIPOS_IMAGEN = ['image/jpeg', 'image/png'];
/** Sube la imagen de ejemplo a Meta (subida reanudable de la app) y regresa el "handle" que pide la plantilla. */
async function subirEjemplo(w, { ruta, mime }) {
  const app = config.whatsappApp?.id;
  if (!app) throw new Error('Falta META_APP_ID en el servidor para subir imágenes de plantillas. Avísale a Kuper.');
  if (!TIPOS_IMAGEN.includes(mime)) throw new Error('La imagen del encabezado debe ser JPG o PNG.');
  const fs = await import('node:fs');
  const bytes = fs.readFileSync(ruta);
  if (bytes.length > 5 * 1024 * 1024) throw new Error('La imagen del encabezado debe pesar menos de 5 MB.');
  const r1 = await hooks.fetch(`${graph()}/${app}/uploads?file_length=${bytes.length}&file_type=${encodeURIComponent(mime)}`, { method: 'POST', headers: { Authorization: `Bearer ${w.token}` }, signal: AbortSignal.timeout(20000) });
  const j1 = await r1.json().catch(() => ({}));
  if (!r1.ok || !j1.id) throw new Error(`Meta no aceptó la imagen: ${j1.error?.error_user_msg || j1.error?.message || r1.status}`);
  const r2 = await hooks.fetch(`${graph()}/${j1.id}`, { method: 'POST', headers: { Authorization: `OAuth ${w.token}`, file_offset: '0' }, body: bytes, signal: AbortSignal.timeout(60000) });
  const j2 = await r2.json().catch(() => ({}));
  if (!r2.ok || !j2.h) throw new Error(`Meta no aceptó la imagen: ${j2.error?.error_user_msg || j2.error?.message || r2.status}`);
  return j2.h;
}
export const cuantasVariables = (cuerpo) => Math.max(0, ...[...String(cuerpo || '').matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1])));

const primerNombre = (n) => String(n || '').trim().split(/\s+/)[0] || '';
/** Valores de las variables para un contacto. variables: [{ fuente, texto }] */
export function valores(client, lead, variables) {
  return (variables || []).map((v) => {
    const x = v.fuente === 'nombre' ? primerNombre(lead.nombre) : v.fuente === 'empresa' ? lead.empresa : v.fuente === 'etapa' ? embudo.etapaDe(client, lead)?.nombre : v.texto;
    return String(x || v.respaldo || (v.fuente === 'nombre' ? 'hola' : '')).slice(0, 60);
  });
}
export const render = (cuerpo, vals) => String(cuerpo || '').replace(/\{\{(\d+)\}\}/g, (_, n) => vals[Number(n) - 1] ?? `{{${n}}}`);

// ------------------------------------------------------------ campañas
const fila = (r) => (r ? { ...r, filtros: JSON.parse(r.filtros_json || '{}'), variables: JSON.parse(r.variables_json || '[]') } : null);
export const obtener = (clientId, id) => fila(d().prepare('SELECT * FROM difusiones WHERE client_id = ? AND id = ?').get(clientId, Number(id)));
export function listar(clientId) {
  return d().prepare('SELECT * FROM difusiones WHERE client_id = ? ORDER BY id DESC LIMIT 50').all(clientId).map((r) => ({ ...fila(r), ...metricas(r.id) }));
}
export function metricas(id) {
  const c = Object.fromEntries(d().prepare('SELECT status, COUNT(*) n FROM difusion_envios WHERE difusion_id = ? GROUP BY status').all(id).map((r) => [r.status, r.n]));
  const respondieron = d().prepare(`SELECT COUNT(DISTINCT e.lead_id) n FROM difusion_envios e JOIN lead_mensajes m ON m.lead_id = e.lead_id
    WHERE e.difusion_id = ? AND e.status = 'enviado' AND m.rol = 'lead' AND datetime(m.created_at) >= datetime(e.enviado_at)`).get(id).n;
  const total = Object.values(c).reduce((a, n) => a + n, 0);
  return { total, pendientes: c.pendiente || 0, enviados: c.enviado || 0, errores: c.error || 0, respondieron };
}

export function crear(client, b, autor) {
  const nombre = String(b.nombre || '').trim().slice(0, 80);
  const plantilla = String(b.plantilla || '').trim().replace(/\s+/g, '_').toLowerCase().slice(0, 120);
  if (!nombre) throw new Error('Ponle nombre a la campaña.');
  if (!/^[a-z0-9_]+$/.test(plantilla)) throw new Error('Elige la plantilla aprobada de WhatsApp (nombre en minúsculas, sin espacios).');
  const filtros = limpiarFiltros(b.filtros || b);
  const seg = segmento(client, filtros);
  const recurrente = b.recurrente === true || b.recurrente === '1';
  if (!seg.leads.length && !recurrente) throw new Error('El segmento no tiene contactos con WhatsApp. Ajusta los filtros.');
  const cuerpo = String(b.cuerpo || '').slice(0, 1024);
  const n = Math.max(cuantasVariables(cuerpo), (b.variables || []).length);
  const variables = Array.from({ length: n }, (_, i) => {
    const v = (b.variables || [])[i] || {};
    return { fuente: FUENTES[v.fuente] ? v.fuente : 'texto', texto: String(v.texto || '').slice(0, 60) };
  });
  const tope = Math.min(10000, Math.max(1, Number(b.tope_diario) || 250));
  const r = d().prepare(`INSERT INTO difusiones (client_id, nombre, filtros_json, plantilla, idioma, cuerpo, variables_json, tope_diario, creada_por, recurrente, revisada_at, imagen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)`)
    .run(client.id, nombre, JSON.stringify(filtros), plantilla, String(b.idioma || 'es_MX').slice(0, 10), cuerpo, JSON.stringify(variables), tope, autor || null, recurrente ? 1 : 0, linkImagen(b.imagen) || null);
  const id = Number(r.lastInsertRowid);
  const ins = d().prepare('INSERT OR IGNORE INTO difusion_envios (difusion_id, lead_id, telefono) VALUES (?, ?, ?)');
  d().exec('BEGIN');
  try { for (const l of seg.leads) ins.run(id, l.id, String(l.telefono).replace(/\D/g, '')); d().exec('COMMIT'); } catch (e) { d().exec('ROLLBACK'); throw e; }
  db.logEvent({ clientId: client.id, tipo: 'difusion_creada', detalle: `${nombre}: ${seg.leads.length} contactos (por aprobar)` });
  return obtener(client.id, id);
}

export function cambiarEstado(client, id, accion, autor) {
  const c = obtener(client.id, id);
  if (!c) throw new Error('Campaña no encontrada.');
  const pasa = { aprobar: [['borrador'], 'enviando'], pausar: [['enviando'], 'pausada'], reanudar: [['pausada'], 'enviando'], cancelar: [['borrador', 'enviando', 'pausada'], 'cancelada'] }[accion];
  if (!pasa || !pasa[0].includes(c.estado)) throw new Error('Esa acción no aplica a esta campaña.');
  d().prepare(`UPDATE difusiones SET estado = ?, updated_at = datetime('now')${accion === 'aprobar' ? ", aprobada_por = ?, aprobada_at = datetime('now')" : ''} WHERE id = ?`)
    .run(...[pasa[1], ...(accion === 'aprobar' ? [autor || null] : []), c.id]);
  db.logEvent({ clientId: client.id, tipo: `difusion_${accion}`, detalle: `${c.nombre} · ${autor || ''}` });
  return obtener(client.id, id);
}

// ------------------------------------------------------------ envío
export const horaLocal = (t) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: config.timezone || 'America/Mexico_City', hour: '2-digit', hour12: false }).format(t));
/** Manda una plantilla aprobada a un teléfono (directo con el WhatsApp del panel o por el agente) y la deja en el historial del lead. */
export async function enviarPlantilla(client, { telefono, plantilla, idioma = 'es_MX', vals = [], texto = '', leadId = null, autor = '', imagen = '', largo = 60 }) {
  const img = linkImagen(imagen) || imagenPlantilla(client, plantilla);
  const components = vals.length ? [{ type: 'body', parameters: vals.map((t) => ({ type: 'text', text: String(t).slice(0, largo) })) }] : [];
  const memo = texto || `[plantilla ${plantilla}${vals.length ? `: ${vals.join(' | ')}` : ''}]`;
  if (directo(client)) {
    await revisarPlantilla(client, plantilla, idioma, vals, img);
    const t = cacheReq.get(`${client.id}:${plantilla}:${idioma}`);
    if (img && (!t || t.p?.encabezado === 'image')) components.unshift({ type: 'header', parameters: [{ type: 'image', image: { link: img } }] });
    const w = wa(client);
    const r = await hooks.fetch(`${graph()}/${w.phone_id}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${w.token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ messaging_product: 'whatsapp', to: telefono, type: 'template', template: { name: plantilla, language: { code: idioma }, components } }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error?.message || `Meta respondió ${r.status}`);
  } else if (agenteConfigurado(client)) {
    await hooks.agente(client, 'POST', '/plantilla', { telefono, nombre: plantilla, idioma, parametros: vals, memo, ...(img ? { imagen: img } : {}) });
  } else throw new Error('Esta marca no tiene WhatsApp conectado.');
  if (leadId) try { d().prepare("INSERT INTO lead_mensajes (lead_id, rol, texto, autor) VALUES (?, 'agente', ?, ?)").run(leadId, memo.slice(0, 2000), String(autor).slice(0, 80) || null); } catch { /* historial opcional */ }
}
async function mandar(client, camp, lead, tel) {
  const vals = valores(client, lead, camp.variables);
  await enviarPlantilla(client, { telefono: tel, plantilla: camp.plantilla, idioma: camp.idioma, vals, texto: camp.cuerpo ? render(camp.cuerpo, vals) : '', leadId: lead.id, autor: `Campaña: ${camp.nombre}`, imagen: camp.imagen || '' });
}

/** Una vuelta del envío: pocas por minuto, en horario y sin pasar el tope del día. */
export async function enviarPendientes(client, { ahora = hooks.ahora() } = {}) {
  const h = horaLocal(ahora);
  if (h < HORAS[0] || h >= HORAS[1]) return { enviados: 0, fuera_de_horario: true };
  let enviados = 0;
  for (const camp of d().prepare("SELECT * FROM difusiones WHERE client_id = ? AND estado = 'enviando' ORDER BY id").all(client.id).map(fila)) {
    if (camp.recurrente && (!camp.revisada_at || Date.now() - new Date(`${camp.revisada_at.replace(' ', 'T')}Z`) > 20 * 3600000)) {
      // Una vez al día: quien entró al segmento y nunca recibió esta campaña se agrega a la cola.
      const ins = d().prepare('INSERT OR IGNORE INTO difusion_envios (difusion_id, lead_id, telefono) VALUES (?, ?, ?)');
      let nuevos = 0;
      for (const l of segmento(client, camp.filtros, { ahora }).leads) nuevos += ins.run(camp.id, l.id, String(l.telefono).replace(/\D/g, '')).changes;
      d().prepare("UPDATE difusiones SET revisada_at = datetime('now') WHERE id = ?").run(camp.id);
      if (nuevos) db.logEvent({ clientId: client.id, tipo: 'difusion_automatica', detalle: `${camp.nombre}: ${nuevos} contactos nuevos` });
    }
    const hoy = d().prepare("SELECT COUNT(*) n FROM difusion_envios WHERE difusion_id = ? AND status = 'enviado' AND date(enviado_at) = date('now')").get(camp.id).n;
    const cupo = Math.min(POR_VUELTA - enviados, camp.tope_diario - hoy);
    if (cupo <= 0) continue;
    const pendientes = d().prepare("SELECT * FROM difusion_envios WHERE difusion_id = ? AND status = 'pendiente' LIMIT ?").all(camp.id, cupo);
    if (!pendientes.length) {
      if (camp.recurrente) continue; // las automáticas siguen activas: mañana pueden entrar más
      d().prepare("UPDATE difusiones SET estado = 'terminada', updated_at = datetime('now') WHERE id = ?").run(camp.id);
      db.logEvent({ clientId: client.id, tipo: 'difusion_terminada', detalle: camp.nombre });
      continue;
    }
    let seguidos = 0;
    for (const e of pendientes) {
      const lead = db.getLead(client.id, e.lead_id);
      const marca = (status, error = null) => d().prepare("UPDATE difusion_envios SET status = ?, error = ?, enviado_at = datetime('now') WHERE difusion_id = ? AND lead_id = ?").run(status, error, camp.id, e.lead_id);
      if (!lead || embudo.tagsDe(lead).some((t) => BAJA.test(t))) { marca('omitido'); continue; }
      try { await mandar(client, camp, lead, e.telefono); marca('enviado'); enviados++; seguidos = 0; }
      catch (err) {
        marca('error', String(err.message).slice(0, 300));
        // Si fallan varios seguidos (plantilla inválida, token vencido…), se pausa para no quemar la lista.
        if (++seguidos >= 3) {
          d().prepare("UPDATE difusiones SET estado = 'pausada', error = ?, updated_at = datetime('now') WHERE id = ?").run(String(err.message).slice(0, 300), camp.id);
          db.logEvent({ clientId: client.id, tipo: 'difusion_error', detalle: `${camp.nombre}: en pausa por errores (${err.message})` });
          break;
        }
      }
    }
  }
  return { enviados };
}

/** Campañas chicas (pruebas, hasta MAX_AHORA contactos): se aprueban y se mandan en el momento, sin esperar el horario. */
export const MAX_AHORA = 10;
export async function enviarAhora(client, id, autor) {
  let c = obtener(client.id, id);
  if (!c) throw new Error('Campaña no encontrada.');
  if (!['borrador', 'enviando', 'pausada'].includes(c.estado)) throw new Error('Esa campaña ya terminó o se canceló.');
  const pendientes = d().prepare("SELECT * FROM difusion_envios WHERE difusion_id = ? AND status = 'pendiente'").all(c.id);
  if (pendientes.length > MAX_AHORA) throw new Error(`"Enviar ahora" es solo para campañas de hasta ${MAX_AHORA} contactos (esta tiene ${pendientes.length}). Las grandes se mandan en horario para cuidar tu número.`);
  if (c.estado !== 'enviando') {
    d().prepare("UPDATE difusiones SET estado = 'enviando', aprobada_por = COALESCE(aprobada_por, ?), aprobada_at = COALESCE(aprobada_at, datetime('now')), updated_at = datetime('now') WHERE id = ?").run(autor || null, c.id);
    c = obtener(client.id, id);
  }
  let enviados = 0, errores = 0, ultimo = '';
  for (const e of pendientes) {
    const lead = db.getLead(client.id, e.lead_id);
    const marca = (status, error = null) => d().prepare("UPDATE difusion_envios SET status = ?, error = ?, enviado_at = datetime('now') WHERE difusion_id = ? AND lead_id = ?").run(status, error, c.id, e.lead_id);
    if (!lead || embudo.tagsDe(lead).some((t) => BAJA.test(t))) { marca('omitido'); continue; }
    try { await mandar(client, c, lead, e.telefono); marca('enviado'); enviados++; }
    catch (err) { marca('error', String(err.message).slice(0, 300)); errores++; ultimo = err.message; }
  }
  if (!c.recurrente) d().prepare("UPDATE difusiones SET estado = 'terminada', updated_at = datetime('now') WHERE id = ?").run(c.id);
  db.logEvent({ clientId: client.id, tipo: 'difusion_enviar_ahora', detalle: `${c.nombre}: ${enviados} enviados${errores ? `, ${errores} con error` : ''} · ${autor || ''}` });
  return { enviados, errores, error: ultimo };
}

/** Reintentar los que fallaron (después de corregir la plantilla o el token). */
export function reintentarErrores(client, id) {
  const c = obtener(client.id, id);
  if (!c) throw new Error('Campaña no encontrada.');
  const n = d().prepare("UPDATE difusion_envios SET status = 'pendiente', error = NULL WHERE difusion_id = ? AND status = 'error'").run(c.id).changes;
  d().prepare("UPDATE difusiones SET error = NULL WHERE id = ?").run(c.id);
  return n;
}
